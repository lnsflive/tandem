/**
 * Remove leaked tool-call syntax from model text shown in chat and exports.
 * Covers native delimiters, Qwen XML, fenced blocks, and partial fragments.
 */
const TOOL_CALL_BLOCK = /<tool_call>[\s\S]*?<\/tool_call>/gi
const FENCED_TOOL_CALL = /```tool_call[\s\S]*?```/gi
const DELIMITED_TOOL_CALL = /TOOL_CALL\s+[\s\S]*?END_TOOL_CALL/gi
const PARTIAL_DELIMITED = /TOOL_CALL\s*\}?/gi
const END_TOOL_CALL = /\bEND_TOOL_CALL\b/gi
const LOOSE_TOOL_TAGS = /<\/?tool_call>/gi
const LOOSE_FUNCTION_TAGS = /<\/?function[^>]*>/gi
const LOOSE_PARAMETER_TAGS = /<\/?parameter[^>]*>/gi

export function stripResidualToolMarkup(text: string): string {
  if (!text) return ''

  const result = text
    .replace(TOOL_CALL_BLOCK, '')
    .replace(FENCED_TOOL_CALL, '')
    .replace(DELIMITED_TOOL_CALL, '')
    .replace(PARTIAL_DELIMITED, '')
    .replace(END_TOOL_CALL, '')
    .replace(LOOSE_TOOL_TAGS, '')
    .replace(LOOSE_FUNCTION_TAGS, '')
    .replace(LOOSE_PARAMETER_TAGS, '')

  return result
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
