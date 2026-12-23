// Local adapter for the two read-only MCP tools exposed by the handoff experiment.
import Foundation
import FoundationModels

@Generable
enum Action: String {
    case READY, HOLD, UNKNOWN
    case vectalon_workflow_step, vectalon_workflow_evidence
}

@Generable
struct Choice {
    @Guide(description: "Choose the next tool to call, or give the final answer.")
    var action: Action
    @Guide(description: "Optional one-based position for workflow_step.")
    var step: Int?
    @Guide(description: "Optional publication comparison for workflow_evidence.")
    var comparePublication: Bool?
}

@main struct LocalProvider {
    static func main() async {
        let model = SystemLanguageModel.default
        guard model.isAvailable else { exit(2) }
        let input = FileHandle.standardInput.readDataToEndOfFile()
        guard let prompt = String(data: input, encoding: .utf8), !prompt.isEmpty else { exit(3) }
        do {
            let session = LanguageModelSession(model: model)
            let options = GenerationOptions(samplingMode: .greedy, maximumResponseTokens: 128)
            let choice = try await session.respond(to: prompt, generating: Choice.self, options: options).content
            var output: [String: Any] = ["action": choice.action.rawValue]
            if let step = choice.step { output["step"] = step }
            if let compare = choice.comparePublication { output["comparePublication"] = compare }
            FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: output))
        } catch { exit(4) }
    }
}
