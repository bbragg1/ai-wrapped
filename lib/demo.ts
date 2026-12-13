import type { NormalizedConversation, NormalizedMessage, Provider } from "./parsers/types";

// Synthetic history so people can try the experience before their export arrives.

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const CHATS: { title: string; prompts: string[] }[] = [
  { title: "useEffect running twice", prompts: ["why does my react useEffect run twice in dev mode", "ok but how do I stop the api call from firing twice", "thanks that fixed it"] },
  { title: "Python list comprehension", prompts: ["can you turn this loop into a list comprehension", "now make it filter out None values please"] },
  { title: "SQL join help", prompts: ["what's the difference between a left join and an inner join", "write a query that finds customers with no orders"] },
  { title: "Calc 2 integrals", prompts: ["how do I integrate x times e to the x", "explain integration by parts like I'm tired", "can you give me 3 practice problems"] },
  { title: "Essay intro rewrite", prompts: ["rewrite this intro so it sounds less robotic", "make the thesis punchier but keep it academic"] },
  { title: "Cover letter", prompts: ["help me write a cover letter for a data analyst internship", "make it shorter and less desperate lol"] },
  { title: "Meal prep ideas", prompts: ["high protein meal prep ideas under $40 a week", "give me a grocery list for that"] },
  { title: "Gym split", prompts: ["build me a 4 day push pull legs workout split", "my shoulder hurts on bench, what should I swap"] },
  { title: "Sourdough emergency", prompts: ["my sourdough starter smells like nail polish remover is it haunted", "how often should I feed it then"] },
  { title: "Trip to Japan", prompts: ["plan a 7 day itinerary for tokyo and kyoto in april", "what's the cheapest way to get between them"] },
  { title: "Roth IRA basics", prompts: ["explain roth ira vs traditional like I'm 20", "how much should I put in an index fund each month"] },
  { title: "Group chat drama", prompts: ["how do I tell my roommate to stop eating my food without making it weird", "ok that text is too passive aggressive, soften it"] },
  { title: "Fantasy football trade", prompts: ["should I trade my wr1 for two rb2s in fantasy football", "be honest is my team cooked"] },
  { title: "Band name generator", prompts: ["give me 20 band names for a jazz group that only plays video game covers", "more unhinged ones please"] },
  { title: "Why is the sky blue", prompts: ["why is the sky blue but sunsets are orange", "so why isn't the sky purple then?"] },
  { title: "Laptop won't connect to wifi", prompts: ["my windows laptop says connected no internet", "I already restarted the router"] },
  { title: "Debug Docker build", prompts: ["docker build fails with permission denied on npm install", "here's the dockerfile, what's wrong"] },
  { title: "Stats homework", prompts: ["what's the difference between variance and standard deviation", "how do I know when to use a t test"] },
  { title: "Prompt engineering", prompts: ["how do I write a better system prompt for a chatbot", "what's a token anyway?"] },
  { title: "Raccoon diplomacy", prompts: ["write a formal peace treaty between me and the raccoon that lives under my porch"] },
];

export function demoConversations(year = new Date().getFullYear()): NormalizedConversation[] {
  const rand = rng(42);
  const out: NormalizedConversation[] = [];
  const start = new Date(year, 0, 1).getTime();
  const end = Math.min(Date.now(), new Date(year, 11, 31).getTime());
  const providers: Provider[] = ["chatgpt", "chatgpt", "claude"];
  const models = ["gpt-5", "gpt-5", "gpt-5-thinking", "gpt-4o"];

  for (let i = 0; i < 420; i++) {
    const tpl = CHATS[Math.floor(rand() ** 1.4 * CHATS.length)];
    const provider = providers[Math.floor(rand() * providers.length)];
    // Skew toward late evenings and weekdays.
    const day = start + Math.floor(rand() * ((end - start) / 86_400_000)) * 86_400_000;
    const hourPick = rand();
    const hour = hourPick < 0.15 ? Math.floor(rand() * 4) : 9 + Math.floor(rand() ** 0.7 * 15);
    let ts = day + hour * 3_600_000 + Math.floor(rand() * 3_600_000);

    const messages: NormalizedMessage[] = [];
    const rounds = 1 + Math.floor(rand() * tpl.prompts.length * 2);
    for (let r = 0; r < rounds; r++) {
      const text = tpl.prompts[r % tpl.prompts.length];
      messages.push({ role: "user", text, ts, attachments: rand() < 0.05 ? 1 : 0 });
      ts += 20_000 + rand() * 60_000;
      const reply = tpl.title.match(/react|python|sql|docker/i) && r === 0
        ? "Here's how:\n```\n// example\n```"
        : "Sure! Here's a thoughtful answer. ".repeat(4 + Math.floor(rand() * 20));
      messages.push({
        role: "assistant",
        text: reply,
        ts,
        attachments: 0,
        model: provider === "chatgpt" ? models[Math.floor(rand() * models.length)] : undefined,
      });
      ts += 60_000 + rand() * 300_000;
    }
    out.push({
      id: `demo-${i}`,
      title: tpl.title,
      provider,
      createdAt: messages[0].ts,
      messages,
      branches: provider === "chatgpt" && rand() < 0.2 ? 1 : 0,
    });
  }
  return out;
}
