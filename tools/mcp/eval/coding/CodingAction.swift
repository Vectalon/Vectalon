import Foundation
import FoundationModels

@Generable
struct Choice {
    @Guide(description: "One exact tool name from the available tools, or HOLD, READY, UNKNOWN for a final answer.")
    var action: String
    @Guide(description: "One-based step for workflow_step only.")
    var step: Int?
    @Guide(description: "File path for read_file or replace_text.")
    var path: String?
    @Guide(description: "First line for read_file.")
    var start: Int?
    @Guide(description: "Last line for read_file.")
    var end: Int?
    @Guide(description: "Implementation and test strategy for record_plan.")
    var plan: String?
    @Guide(description: "Exact original substring for replace_text.")
    var old: String?
    @Guide(description: "New code for replace_text.")
    var replacement: String?
}

@main struct CodingAction {
    static func main() async {
        let model = SystemLanguageModel.default
        guard model.isAvailable else { exit(2) }
        let data = FileHandle.standardInput.readDataToEndOfFile()
        guard let input = String(data:data, encoding:.utf8) else { exit(3) }
        do {
            let session = LanguageModelSession(model:model, instructions:"Act as a coding agent. Use only available tools. Choose one action per turn to solve the task. Use recent tool results to decide what to do next. Return a final answer when finished.")
            let options = GenerationOptions(samplingMode:.greedy, maximumResponseTokens:512)
            let result = try await session.respond(to:input, generating:Choice.self, options:options).content
            FileHandle.standardOutput.write(Data(result.generatedContent.jsonString.utf8))
        } catch { exit(4) }
    }
}
