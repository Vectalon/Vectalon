// One independent, on-device classification. No tools, files or network access requested.
import Foundation
import FoundationModels

@main struct LocalDecision {
    static func main() async {
        let model = SystemLanguageModel.default
        guard model.isAvailable else { exit(2) }
        guard let prompt = readLine(), !prompt.isEmpty else { exit(3) }
        do {
            let session = LanguageModelSession(model: model)
            let options = GenerationOptions(samplingMode: .greedy, maximumResponseTokens: 16)
            let response = try await session.respond(to: prompt, options: options)
            let action = response.content.trimmingCharacters(in: .whitespacesAndNewlines)
            print(["CHECK", "STOP", "READY"].contains(action) ? action : "INVALID")
        } catch {
            exit(4)
        }
    }
}
