/**
 * ask_user — pause the agent loop and prompt the user for clarification.
 *
 * This is a *control-flow* tool. The loop itself implements the wait by
 * calling the askUserCallback that was supplied at runAgentLoop() invocation
 * time, and does not delegate to this tool's execute() at all (see loop.ts).
 *
 * We still register the tool here so its schema is advertised to the LLM and
 * the registry has an entry for it. If a caller forgets to wire
 * askUserCallback, the loop returns a structured error to the model.
 */

import type { Tool } from '@/agent/tools/types'

interface Args {
  question: string
}

export const askUserTool: Tool<Args> = {
  name: 'ask_user',
  description:
    'Ask the user a clarifying question and WAIT for their answer before continuing. ' +
    'Use when: (1) the goal is genuinely ambiguous (e.g. multiple reasonable interpretations), ' +
    'or (2) after reasonable DOM exploration you still cannot find the key elements / values / states ' +
    'needed to complete the task. In case (2), ask the user for the exact keyword, label, CSS class, ' +
    'or manual operation steps that would help you locate the missing information. ' +
    'Prefer proceeding autonomously when defaults are obvious.',
  parameters: {
    type: 'object',
    properties: {
      question: { type: 'string', description: 'Question shown to the user. Concise, in the user\'s language.' },
    },
    required: ['question'],
    additionalProperties: false,
  },
  // n/a — handled directly by the loop (no approval, no execute).
  defaultRequireApproval: false,

  async execute(_args) {
    // Loop intercepts ask_user before reaching here.
    void _args
    return { ok: false, error: 'ask_user is handled by the loop, not the tool.' }
  },
}
