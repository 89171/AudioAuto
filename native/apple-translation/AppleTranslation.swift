import Foundation
import NaturalLanguage
import Translation

private struct Request: Decodable {
    let id: Int
    let action: String
    let source: String
    let target: String
    let text: String?
}

private struct Reply: Encodable {
    let id: Int
    var text: String? = nil
    var status: String? = nil
    var error: String? = nil
}

private func send(_ reply: Reply) {
    guard var data = try? JSONEncoder().encode(reply) else { return }
    data.append(10)
    try? FileHandle.standardOutput.write(contentsOf: data)
}

private func language(_ identifier: String) -> Locale.Language {
    Locale.Language(identifier: identifier == "zh" ? "zh-Hans" : identifier)
}

private func languageStatus(from source: Locale.Language, to target: Locale.Language) async -> String {
    if source == target { return "same" }
    let availability: LanguageAvailability
    #if AUTOTEXT_TRANSLATION_STRATEGY
    if #available(macOS 26.4, *) {
        availability = LanguageAvailability(preferredStrategy: .lowLatency)
    } else {
        availability = LanguageAvailability()
    }
    #else
    availability = LanguageAvailability()
    #endif
    switch await availability.status(from: source, to: target) {
    case .installed: return "installed"
    case .supported: return "needsDownload"
    case .unsupported: return "unsupportedPair"
    @unknown default: return "unsupportedPair"
    }
}

private func errorCode(_ error: Error) -> String {
    if error is CancellationError { return "cancelled" }
    if let error = error as? TranslationError {
        switch error {
        case .notInstalled: return "needsDownload"
        case .unsupportedSourceLanguage, .unsupportedTargetLanguage, .unsupportedLanguagePairing: return "unsupportedPair"
        case .unableToIdentifyLanguage: return "unknownSource"
        case .alreadyCancelled: return "cancelled"
        default: break
        }
    }
    return "translationFailed"
}

@MainActor
private final class Translator {
    private var activePair: (Locale.Language, Locale.Language)?
    private var session: TranslationSession?

    func handle(_ request: Request) async -> Reply {
        let target = language(request.target)
        if request.action == "status" {
            let status = await languageStatus(from: language(request.source), to: target)
            return Reply(id: request.id, status: status)
        }
        guard request.action == "translate", let text = request.text else {
            return Reply(id: request.id, error: "invalidRequest")
        }
        let source: Locale.Language
        if request.source == "auto" {
            let recognizer = NLLanguageRecognizer()
            recognizer.processString(text)
            guard let detected = recognizer.dominantLanguage else {
                return Reply(id: request.id, error: "unknownSource")
            }
            source = language(detected.rawValue)
        } else {
            source = language(request.source)
        }
        if source == target { return Reply(id: request.id, text: text) }

        if activePair?.0 != source || activePair?.1 != target || session == nil {
            session?.cancel()
            #if AUTOTEXT_TRANSLATION_STRATEGY
            if #available(macOS 26.4, *) {
                session = TranslationSession(installedSource: source, target: target, preferredStrategy: .lowLatency)
            } else {
                session = TranslationSession(installedSource: source, target: target)
            }
            #else
            session = TranslationSession(installedSource: source, target: target)
            #endif
            activePair = (source, target)
        }

        guard let session else { return Reply(id: request.id, error: "translationFailed") }
        do {
            let response = try await session.translate(text)
            return Reply(id: request.id, text: response.targetText)
        } catch {
            self.session = nil
            activePair = nil
            return Reply(id: request.id, error: errorCode(error))
        }
    }
}

@main
private struct AppleTranslation {
    @MainActor
    static func main() async {
        let translator = Translator()
        let decoder = JSONDecoder()
        do {
            for try await line in FileHandle.standardInput.bytes.lines {
                guard let request = try? decoder.decode(Request.self, from: Data(line.utf8)) else { continue }
                send(await translator.handle(request))
            }
        } catch { exit(1) }
    }
}
