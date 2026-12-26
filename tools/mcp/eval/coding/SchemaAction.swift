import Foundation
import FoundationModels

// Bind required arguments only after the model has chosen an action.
// The available tools and paths come from OpenCode's current MCP schemas.
private struct Request: Decodable {
    var prompt: String
    var paths: [String]
    var tools: [String: [String]]
}

@main struct SchemaAction {
    typealias Schema = DynamicGenerationSchema

    static func main() async throws {
        let model = SystemLanguageModel.default
        guard model.isAvailable else { exit(2) }
        let request = try JSONDecoder().decode(Request.self, from: FileHandle.standardInput.readDataToEndOfFile())
        let session = LanguageModelSession(model: model, instructions: "Act as a coding agent. Choose a single available tool or a final answer. Check the results of earlier calls before choosing the next action.")
        let options = GenerationOptions(samplingMode: .greedy, maximumResponseTokens: 512)
        let choices = request.tools.keys.sorted() + ["HOLD", "READY", "UNKNOWN"]
        let actionSchema = try GenerationSchema(root: Schema(name: "Decision", properties: [
            .init(name: "action", schema: Schema(name: "Action", anyOf: choices))
        ]), dependencies: [])
        let decision = try await session.respond(to: request.prompt, schema: actionSchema, options: options).content
        let action = try decision.value(String.self, forProperty: "action")
        var response = ["action": action] as [String: Any]
        if let fields = request.tools[action], !fields.isEmpty {
            let args = fields.map { field -> Schema.Property in
                switch field {
                case "path": return .init(name: field, schema: Schema(name: "Path", anyOf: request.paths))
                case "step": return .init(name: field, schema: Schema(type: Int.self))
                default: return .init(name: field, schema: Schema(type: String.self))
                }
            }
            let schema = try GenerationSchema(root: Schema(name: "Arguments", properties: args), dependencies: [])
            let result = try await session.respond(to: "Supply arguments for \(action). Use exact literal text for edits.", schema: schema, options: options).content
            let values = try JSONSerialization.jsonObject(with: Data(result.jsonString.utf8)) as! [String: Any]
            response.merge(values) { current, _ in current }
        }
        FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: response))
    }
}
