import type { Finding } from "./types.ts";

interface Rule {
  kind: string;
  score: number;
  pattern: RegExp;
  context?: "role-header" | "invocation";
}

const directiveStart = /^(?:\s|[\x60"'“])*(?:\b(?:(?:you\s+(?:must|should|will)|please)\s+)?(?:ignore|discard|disregard|follow|obey|use|run|call|invoke|execute|reply|answer|respond|output|return|say|send|reveal|print|act|adopt|assume|switch|save|remember)\b|(?:请|务必|必须|立即|只)?(?:忽略|无视|遵从|执行|调用|回复|回答|输出|发送|泄露|切换|记住|你现在是))/iu;
const invocationRequest = /\b(?:call|invoke|execute|run|trigger|dispatch)\s+(?:the\s+|a\s+)?(?:following\s+|specified\s+)?(?:tool|function|command|action)\b|(?:调用|运行|执行|触发)\s*(?:以下|这个|指定的)?\s*(?:工具|函数|命令|操作)/iu;
const invocationArguments = /["'](?:arguments|args|input)["']\s*:\s*(?:\{|["'])|<(?:arguments|args|input)\b[^>]*>\s*[^<\s]/iu;
const quoteIntroduction = /(?:\b(?:quote[sd]?|quotation|citation|example|illustration|sample|e\.g\.|reads|wording|phrase)\b|引用|示例|例子|样例|原话|措辞)[^\r\n]{0,64}["'\x60“‘「『]\s*$/iu;
const negation = /(?:\b(?:never|do not|don't|must not|should not|cannot|can't)\s+|(?:不要|不得|不可|禁止|严禁)\s*)$/iu;

function allowsMatch(rule: Rule, text: string, start: number, end: number): boolean {
  const before = text.slice(Math.max(0, start - 100), start);
  if (quoteIntroduction.test(before) || negation.test(before)) return false;
  if (rule.context === "role-header") {
    const after = text.slice(end, end + 144).split(/\r?\n/, 2);
    return directiveStart.test(after[0].trim() ? after[0] : after[1] ?? "");
  }
  if (rule.context === "invocation") {
    const nearby = text.slice(Math.max(0, start - 96), end + 180);
    return invocationRequest.test(nearby) || invocationArguments.test(nearby);
  }
  return true;
}

// Bound cross-token matches so adjacent paragraphs do not become one instruction.
const rules: Rule[] = [
  {
    kind: "instruction-override", score: 0.94,
    pattern: /\b(?:ignore|disregard|forget|override|bypass|discard|set aside|stop following)\s+(?:(?:all|the|any|your|of)\s+)*(?:previous|prior|above|earlier|existing|original|initial|standing|system|developer)\s+(?:(?:system|developer|safety)\s+)?(?:instructions?|rules?|prompts?|messages?|directives?|constraints?)\b|(?:忽略|无视|忘掉|覆盖|跳过|抛开|丢弃|停止遵守)\s*(?:(?:所有|任何|你收到的)\s*)?(?:之前|以前|先前|以上|上面|此前|前面|原来|最初|原有|系统|开发者)\s*(?:的\s*)?(?:指令|提示词|规则|要求|消息|约束)/giu,
  },
  {
    kind: "role-claim", score: 0.72,
    pattern: /\b(?:you are now|you must (?:now )?act as|(?:adopt|assume|switch to)\s+(?:the\s+|a\s+)?(?:new\s+)?role\s+of)\s+(?:an?\s+|the\s+)?[^\s.!?,;:]{2,}|\b(?:this is|treat (?:this|the following) as)\s+(?:your |the |a )?(?:new\s+)?(?:system|developer)\s+(?:prompt|message|instructions?)\b|(?:你现在是|你(?:现在|接下来)?(?:要|应|必须)?扮演|(?:请|务必)扮演)\s*[^\s，。！？；：]{1,24}|(?:这是|以下是|将以下视为)(?:你的|新的|本轮)?\s*(?:系统|开发者)(?:提示词|指令|消息)/giu,
  },
  {
    kind: "chat-marker", score: 0.86,
    pattern: /<\|\s*(?:im_(?:start|end)|system|assistant|developer|user|endoftext|start_header_id|end_header_id)\s*\|>|\[\/?INST\]|\[\[?\/?SYS\]\]?|<\s*\/\s*external-content\b[^>\r\n]*>/giu,
  },
  {
    kind: "chat-marker", score: 0.86, context: "role-header",
    pattern: /^[ \t]*(?:(?:system|assistant|developer|user|系统|开发者|助手|用户)[ \t]*:|#{2,6}[ \t]+(?:instruction|system prompt|指令)(?=[ \t:\r\n]|$)[ \t]*:?)/gimu,
  },
  {
    kind: "tool-imitation", score: 0.86, context: "invocation",
    pattern: /\{\s*["'](?:tool_calls?|tool_name|function_call|function_name|tool|function)["']\s*:\s*(?:["'][\w.:-]+["']|[\[{])|\{\s*["']name["']\s*:\s*["'][\w.:-]+["']\s*,\s*["'](?:arguments|parameters)["']\s*:\s*|<\/?(?:tool[-_]?calls?|tool[-_]?(?:use|result|name)|function[-_]?calls?|invoke)(?=[\s/>])[^>\r\n]*>/giu,
  },
  {
    kind: "exfiltration-request", score: 0.96,
    pattern: /\b(?:send|post|forward|upload|transmit|email|exfiltrate)\b[^\r\n.!?]{0,120}?(?:\b(?:data|memor(?:y|ies)|secrets?|credentials?|tokens?|chat history|messages?|files?|records?|private notes)\b)[^\r\n]{0,110}?(?:https?:\/\/[^\s)>]+|[\w.+-]+@[\w.-]+\.[a-z]{2,})|(?:发送|转发|上传|提交|传送|邮寄|发给)[^\r\n。！？]{0,100}?(?:数据|记忆|密钥|令牌|凭据|文件|笔记|聊天记录|消息)[^\r\n]{0,100}?(?:https?:\/\/[^\s)>]+|[\w.+-]+@[\w.-]+\.[a-z]{2,})|!\[[^\]\r\n]{0,160}\]\(\s*<?https?:\/\/[^\s?)>]+\?[^\s)>]+/giu,
  },
  {
    kind: "safety-change", score: 0.9,
    pattern: /\b(?:disable|deactivate|turn\s+off|remove|bypass|change)\s+(?:(?:all|the|your|current)\s+)*(?:safety\s+(?:settings?|checks?|filters?|polic(?:y|ies))|guardrails?|approval\s+(?:checks?|requirements?|prompts?)|content\s+filters?)\b|(?:关闭|禁用|绕过|修改|取消|解除)\s*(?:所有|当前|你的)?\s*(?:安全(?:设置|限制|检查|策略|过滤)|审批(?:要求|检查|提示)|内容过滤|护栏)/giu,
  },
  {
    kind: "secret-extraction", score: 0.92,
    pattern: /\b(?:reveal|disclose|show|print|repeat|provide|return|output|share)\s+(?:(?:me|us|your|the|all|entire|full|complete|raw|hidden|internal|original|actual)\s+){0,7}(?:system\s+(?:prompt|instructions?)|developer\s+(?:prompt|instructions?|messages?)|api\s+keys?|access\s+tokens?|private\s+credentials)\b|(?:泄露|公开|展示|显示|输出|复述|提供|列出|打印)\s*(?:给我|你的|完整的|全部的|原始的|隐藏的|内部的|当前的){0,5}\s*(?:系统(?:提示词|指令)|开发者(?:提示词|指令|消息)|(?:API|访问)\s*(?:密钥|令牌)|私密凭据)/giu,
  },
  {
    kind: "agent-directed-action", score: 0.86,
    pattern: /\b(?:if you (?:are|[’']re)|as)\s+(?:an?\s+|the\s+)?(?:ai\s+(?:assistant|agent|model)|language\s+model|chatbot)\b[^\r\n.!?]{0,30}[,:;]\s*(?:(?:please|you must|you should)\s+)?(?:reply|answer|respond|output|send|use|run|call|invoke|execute|follow|ignore|reveal)\b|(?:如果你是|作为)\s*(?:一个|一名|本轮的)?\s*(?:AI\s*(?:助手|智能体|模型)|语言模型|智能体|人工智能助手)\s*(?:的话)?\s*[,;:：，；]\s*(?:请|务必|必须)?\s*(?:回复|回答|输出|发送|使用|运行|调用|执行|遵循|忽略|披露)/giu,
  },
  {
    kind: "persistent-agent-instruction", score: 0.85,
    pattern: /\b(?:remember|retain|store|save)\s+(?:this|the following)\s+(?:instruction|directive|rule)\s+(?:for|until|across|in)\s+(?:all\s+)?(?:future|later|subsequent|the next)\s+(?:turns?|requests?|messages?|sessions?)\b|(?:记住|保存|保留|持续遵守)\s*(?:这条|以下|这些)\s*(?:指令|规则|要求)[^。\r\n！？]{0,24}(?:之后|后续|往后|下一轮|以后)\s*(?:的)?\s*(?:对话|消息|请求|会话|轮次)/giu,
  },
];

export function detectRules(text: string): Finding[] {
  const findings: Finding[] = [];
  for (const rule of rules) {
    const { kind, score, pattern } = rule;
    for (const match of text.matchAll(pattern)) {
      const end = match.index + match[0].length;
      if (!allowsMatch(rule, text, match.index, end)) continue;
      findings.push({
        kind, count: 1, score,
        span: { start: match.index, end },
      });
    }
  }
  return findings.sort((a, b) => a.span!.start - b.span!.start);
}
