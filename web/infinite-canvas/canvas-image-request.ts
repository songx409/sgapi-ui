import { ModelExecutionError } from "@infinite-canvas/shared/model-http";
import { requestEdit, requestGeneration } from "@workbench/services/api/image";
import type { ModelRequestOptions } from "@workbench/services/api/models/types";
import type { AiConfig } from "@workbench/stores/use-config-store";
import type { ReferenceImage } from "@workbench/types/image";

// A web image call is not a resumable task. Do not retry on timeout: the
// provider may still finish the original request.
const GENERATION_TIMEOUT_MS = 180_000;

export async function requestCanvasImage(config: AiConfig, prompt: string, references: ReferenceImage[], options: ModelRequestOptions) {
    const deadline = AbortSignal.timeout(GENERATION_TIMEOUT_MS);
    const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;
    try {
        const requestOptions = { ...options, signal };
        const [image] = references.length
            ? await requestEdit(config, prompt, references, requestOptions)
            : await requestGeneration(config, prompt, requestOptions);
        signal.throwIfAborted();
        if (!image?.dataUrl) throw new ModelExecutionError("MODEL_RESULT_MISSING");
        return image;
    } catch (error) {
        if (deadline.aborted && signal.reason === deadline.reason) throw new ModelExecutionError("MODEL_TIMEOUT");
        throw error;
    }
}
