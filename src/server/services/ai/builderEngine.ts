import type { AIBuildRequest, AIBuildResponse } from '../../../shared/types/models.ts';
import { runMultiAgentAIBuilder, type AIBuildExecutionOptions } from './multiAgentPipeline.ts';

export async function runAIBuilder(
  request: AIBuildRequest,
  options?: AIBuildExecutionOptions
): Promise<AIBuildResponse> {
  return runMultiAgentAIBuilder(request, options);
}
