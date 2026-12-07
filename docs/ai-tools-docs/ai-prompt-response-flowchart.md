# AI Prompt & Response Flowchart

This flowchart illustrates the AI prompt construction, LLM invocation, tool-calling loop, and final response handling implemented in [`src/agent/loop.ts`](../src/agent/loop.ts) and [`src/llm/client.ts`](../src/llm/client.ts).

```mermaid
flowchart TD
    Start(["User Task Input<br/>(POST /v1/agent/runs)"]) --> Init["Initialize Messages:<br/>1. System Prompt (Role, Snapshot Time, Guardrails)<br/>2. User Prompt (task)"]
    Init --> StartTimer["Start Deadline Timer (timeoutS)<br/>step = 1"]

    StartTimer --> CheckAbort{"Deadline<br/>Exceeded?"}
    CheckAbort -- Yes --> ErrDeadline["Throw DeadlineExceededError"]

    CheckAbort -- No --> StepCheck{"step <= maxSteps?"}
    StepCheck -- No --> MaxStepsResult["Return AgentRunResult:<br/>'Reached maximum step limit...'<br/>+ trace & timings"]

    StepCheck -- Yes --> CallLLM["callLLM(messages, OPENAI_TOOLS)<br/>temperature=0.1, tool_choice='auto'<br/>(record llm_ms)"]
    CallLLM --> Provider{"LLM_PROVIDER?"}
    Provider -- "gemini" --> GeminiAPI["POST Gemini OpenAI-compat API<br/>(with GEMINI_API_KEY)"]
    Provider -- "llama" --> LlamaAPI["POST Local llama-server /v1/chat/completions<br/>(enable_thinking: false)"]

    GeminiAPI --> CheckHTTP{"HTTP 2xx &<br/>choices[0].message?"}
    LlamaAPI --> CheckHTTP
    CheckHTTP -- No --> ErrLLM["Throw LLM Request Error<br/>(e.g. 503 Loading model)"]

    CheckHTTP -- Yes --> AppendMsg["Append Assistant Message<br/>to messages[]"]
    AppendMsg --> HasTools{"message.tool_calls<br/>present?"}

    HasTools -- No --> FinalAnswer["Return AgentRunResult:<br/>answer (content || 'No response generated.'),<br/>trace (steps, validation_errors),<br/>timings (total_ms, llm_ms, tool_ms)"]

    HasTools -- Yes --> NextTool{"More<br/>tool_calls?"}
    NextTool -- Yes --> ParseArgs["Parse JSON Arguments"]
    ParseArgs --> ValidJSON{"Valid JSON?"}
    ValidJSON -- No --> ValErr["validationError = true"]
    ValidJSON -- Yes --> ExecTool["executeTool(name, parsedArgs, signal)<br/>(record tool_ms)"]

    ExecTool --> AbortMid{"Aborted<br/>mid-tool?"}
    AbortMid -- Yes --> ErrDeadline
    AbortMid -- No --> ToolResult["Build Tool Payload<br/>(result or error)"]
    ValErr --> ToolResult

    ToolResult --> AppendTool["Append role='tool' Message<br/>to messages[]"]
    AppendTool --> NextTool

    NextTool -- No --> IncStep["Push TraceStep & step++"]
    IncStep --> CheckAbort
```
