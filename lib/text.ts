// Text heuristics that stand in for an LLM: stopwords, topic keywords, rare-word scoring.

export const STOPWORDS = new Set(
  `a about above after again against all also am an and any are aren't as at be because been before being
below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during
each few for from further get got had hadn't has hasn't have haven't having he he'd he'll he's her here here's
hers herself him himself his how how's i i'd i'll i'm i've if in into is isn't it it's its itself just let's
like make me more most mustn't my myself need no nor not now of off on once one only or other ought our ours
ourselves out over own really same shan't she she'd she'll she's should shouldn't so some such than that that's
the their theirs them themselves then there there's these they they'd they'll they're they've this those through
to too under until up use used using very want was wasn't we we'd we'll we're we've were weren't what what's when
when's where where's which while who who's whom why why's will with won't would wouldn't you you'd you'll you're
you've your yours yourself yourselves yes yeah ok okay okay. thanks thank please pls hi hey hello can could
would something anything thing things way also give tell write help know think go going still even much many
well back new good best better sure right make made let lets get gets getting want wants wanted
one two three first last next another every via etc i'm im dont doesnt cant wont`.split(/\s+/),
);

export const WORD_RE = /[a-z][a-z'-]{1,24}/g;

export function contentWords(text: string): string[] {
  const words = text.toLowerCase().match(WORD_RE) ?? [];
  return words
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

export interface TopicDef {
  id: string;
  label: string;
  emoji: string;
  keywords: string[];
}

export const TOPICS: TopicDef[] = [
  { id: "code", label: "Coding", emoji: "💻", keywords: ["code", "function", "error", "python", "javascript", "typescript", "react", "bug", "api", "sql", "java", "css", "html", "debug", "compile", "git", "github", "npm", "variable", "array", "class", "database", "server", "script", "regex", "docker", "deploy", "frontend", "backend", "c++", "rust", "node", "json", "terminal", "linux", "algorithm"] },
  { id: "school", label: "School & studying", emoji: "📚", keywords: ["homework", "exam", "quiz", "class", "professor", "essay", "assignment", "study", "lecture", "textbook", "midterm", "final", "course", "grade", "semester", "thesis", "citation", "syllabus", "notes", "flashcards"] },
  { id: "math", label: "Math & stats", emoji: "🧮", keywords: ["equation", "integral", "derivative", "calculus", "probability", "matrix", "theorem", "proof", "algebra", "statistics", "regression", "variance", "solve", "formula", "graph", "function", "vector", "limit"] },
  { id: "writing", label: "Writing & editing", emoji: "✍️", keywords: ["rewrite", "essay", "paragraph", "email", "draft", "proofread", "grammar", "tone", "edit", "story", "poem", "blog", "caption", "letter", "summarize", "summary", "outline", "wording", "sentence"] },
  { id: "career", label: "Work & career", emoji: "💼", keywords: ["resume", "interview", "job", "cover", "linkedin", "manager", "salary", "career", "internship", "meeting", "client", "presentation", "slides", "boss", "promotion", "offer", "recruiter"] },
  { id: "health", label: "Health & fitness", emoji: "💪", keywords: ["workout", "gym", "protein", "calories", "diet", "sleep", "pain", "doctor", "symptoms", "exercise", "running", "muscle", "lift", "weight", "health", "injury", "stretch"] },
  { id: "food", label: "Food & cooking", emoji: "🍳", keywords: ["recipe", "cook", "bake", "dinner", "lunch", "breakfast", "chicken", "pasta", "oven", "ingredients", "meal", "sauce", "restaurant", "grill", "rice"] },
  { id: "money", label: "Money", emoji: "💸", keywords: ["budget", "invest", "stock", "stocks", "tax", "taxes", "loan", "credit", "money", "savings", "crypto", "rent", "mortgage", "price", "cost", "income", "401k", "roth", "etf"] },
  { id: "travel", label: "Travel", emoji: "✈️", keywords: ["trip", "travel", "flight", "hotel", "itinerary", "visit", "vacation", "airport", "beach", "city", "country", "passport", "tour"] },
  { id: "relationships", label: "People & feelings", emoji: "💬", keywords: ["friend", "girlfriend", "boyfriend", "relationship", "date", "dating", "text", "crush", "family", "mom", "dad", "roommate", "feel", "feeling", "anxious", "sad", "advice", "argument"] },
  { id: "creative", label: "Creative projects", emoji: "🎨", keywords: ["design", "logo", "image", "art", "music", "song", "lyrics", "video", "game", "character", "drawing", "photo", "edit", "youtube", "tiktok", "brand", "name", "ideas"] },
  { id: "science", label: "Science & how things work", emoji: "🔬", keywords: ["physics", "chemistry", "biology", "space", "planet", "energy", "atom", "cell", "evolution", "climate", "experiment", "molecule", "quantum", "gravity"] },
  { id: "sports", label: "Sports", emoji: "🏟️", keywords: ["game", "team", "season", "player", "nba", "nfl", "mlb", "soccer", "baseball", "basketball", "football", "playoffs", "fantasy", "draft", "score", "coach"] },
  { id: "tech", label: "Tech & gadgets", emoji: "📱", keywords: ["iphone", "laptop", "windows", "mac", "android", "computer", "pc", "wifi", "router", "phone", "install", "settings", "app", "chrome", "gpu", "monitor", "keyboard"] },
  { id: "ai", label: "AI itself", emoji: "🤖", keywords: ["chatgpt", "claude", "gpt", "llm", "prompt", "model", "openai", "anthropic", "gemini", "ai", "agent", "tokens"] },
];

const TOPIC_INDEX = new Map<string, string[]>();
for (const t of TOPICS) for (const k of t.keywords) TOPIC_INDEX.set(k, [...(TOPIC_INDEX.get(k) ?? []), t.id]);

/** Score a conversation's text against topic keyword lists; returns topic ids with ≥2 keyword hits. */
export function topicsFor(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z0-9+]{2,}/g) ?? [];
  const hits = new Map<string, number>();
  for (const w of words) for (const id of TOPIC_INDEX.get(w) ?? []) hits.set(id, (hits.get(id) ?? 0) + 1);
  return [...hits.entries()].filter(([, n]) => n >= 2).map(([id]) => id);
}

/** Prompts that look like pasted code, logs or data rather than something typed. */
export function looksPasted(text: string): boolean {
  if (text.includes("```") || /https?:\/\//.test(text)) return true;
  const letters = (text.match(/[a-z\s]/gi) ?? []).length;
  return letters / Math.max(1, text.length) < 0.8;
}
