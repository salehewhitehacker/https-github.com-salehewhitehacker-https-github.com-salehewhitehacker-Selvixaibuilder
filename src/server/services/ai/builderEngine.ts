import type { AIBuildRequest, AIBuildResponse } from '../../../shared/types/models.ts';
import { runMultiAgentAIBuilder } from './multiAgentPipeline.ts';

export async function runAIBuilder(request: AIBuildRequest): Promise<AIBuildResponse> {
  return runMultiAgentAIBuilder(request);
}
