import type { ChallengeInput, GenerationProvider } from '../services/challenges.js';
import { CATEGORIES } from './catalog.js';

const ANGLES: Record<string, { name: string; objective: string; instruction: (o: string) => string; type: ChallengeInput['submissionType']; difficulty: number }[]> = {
  creativity: [
    { name: 'constraint-remix', objective: 'Reinterpret an object under a strict visual constraint', type: 'image', difficulty: 3, instruction: (o) => `Reimagine ${o} using only three straight lines, two circles, and one solid color field. Submit the image plus a 60-word note explaining what you removed and why the remaining elements still read as the subject.` },
    { name: 'unexpected-context', objective: 'Place an object in an unexpected but believable context', type: 'image', difficulty: 2, instruction: (o) => `Draw or compose ${o} in a setting where it does not normally belong, but make the scene internally believable. Include one visual clue that explains the mismatch. Submit one image and a short note listing the clue.` },
    { name: 'before-after', objective: 'Show a transformation through visual contrast', type: 'image', difficulty: 3, instruction: (o) => `Create a two-panel composition showing ${o} before and after a small but meaningful change. Keep the framing identical in both panels. Submit the image and explain what the change represents in under 80 words.` },
  ],
  photography: [
    { name: 'extreme-crop', objective: 'Make an ordinary subject unrecognizable through framing', type: 'image', difficulty: 2, instruction: (o) => `Photograph ${o} so tightly that a viewer needs a moment to identify it. Keep at least one recognizable texture. Submit one image and describe the first thing your eye notices.` },
    { name: 'reflection-study', objective: 'Use a reflective surface to reframe a subject', type: 'image', difficulty: 3, instruction: (o) => `Photograph ${o} primarily through a reflection (water, glass, or metal). Keep the reflection dominant in the frame. Submit one image and explain which part is the reflection and which is direct.` },
    { name: 'scale-trick', objective: 'Make a subject look much larger or smaller than it is', type: 'image', difficulty: 3, instruction: (o) => `Use forced perspective to change the apparent scale of ${o}. No digital compositing. Submit one image and describe the camera position that creates the effect.` },
  ],
  intelligence: [
    { name: 'constraint-deduction', objective: 'Deduce an answer under overlapping constraints', type: 'structured', difficulty: 4, instruction: (o) => `Three boxes are labeled: "${o}", "empty", and "mixed". Every label is wrong. You may open one box and draw a single item. Explain which box you open and how you can then label all boxes correctly.` },
    { name: 'invariant-hunt', objective: 'Find what stays the same across transformations', type: 'text', difficulty: 3, instruction: (o) => `Consider several different transformations of ${o}. Identify one property that must remain unchanged in every case, prove why it cannot change, and give a counterexample for a property that can. Write 150-250 words.` },
    { name: 'error-detection', objective: 'Locate a hidden inconsistency in reasoning', type: 'structured', difficulty: 3, instruction: (o) => `A friend claims: "If I see ${o}, the weather is good. The weather is good, therefore I must be seeing ${o}." Identify the logical error, name the fallacy, and rewrite the argument validly in under 120 words.` },
  ],
  art: [
    { name: 'shape-limit', objective: 'Build a scene from a restricted shape vocabulary', type: 'image', difficulty: 3, instruction: (o) => `Illustrate ${o} using only circles, triangles, and rectangles — no freehand curves or gradients. Use at most four colors. Submit one image and list the shapes you relied on most.` },
    { name: 'emotion-without-face', objective: 'Express an emotion without drawing a face', type: 'image', difficulty: 3, instruction: (o) => `Convey a specific emotion through a scene featuring ${o} without using any facial expression. Submit one image, name the emotion, and explain the three visual cues you used.` },
    { name: 'impossible-structure', objective: 'Design a visually impossible but readable structure', type: 'image', difficulty: 4, instruction: (o) => `Draw an impossible architectural structure whose central motif is ${o}. It should read clearly at thumbnail size. Submit one image and describe where the contradiction occurs.` },
  ],
  video: [
    { name: 'reverse-motion', objective: 'Use reversed motion to change meaning', type: 'video', difficulty: 3, instruction: (o) => `Create a 10-20 second clip where a reversed action involving ${o} creates a new meaning when played backward. Submit both the final clip and one sentence describing the original action.` },
    { name: 'single-take', objective: 'Tell a micro-story in one continuous shot', type: 'video', difficulty: 4, instruction: (o) => `Create a 20-30 second single continuous shot centered on ${o}. No cuts. Use movement or focus to direct attention. Submit the video and describe the one moment where attention shifts.` },
    { name: 'sound-first', objective: 'Edit visuals to a self-created sound motif', type: 'video', difficulty: 3, instruction: (o) => `Record three short sounds made by ${o}, arrange them into a 15-second rhythm, then cut visuals to match. Submit the video and list the three sounds in order.` },
  ],
  writing: [
    { name: 'constrained-vocabulary', objective: 'Write a scene without certain common words', type: 'text', difficulty: 4, instruction: (o) => `Write a 200-300 word scene about ${o} without using the words "was", "very", "good", or "said". Mark the most difficult sentence and explain why in one line after the scene.` },
    { name: 'object-viewpoint', objective: 'Narrate from the perspective of an object', type: 'text', difficulty: 3, instruction: (o) => `Write 180-280 words narrated by ${o}, which can observe but cannot speak to humans. Give the narrator a distinct voice and one strong desire. No anthropomorphic body parts.` },
    { name: 'sentence-ladder', objective: 'Expand a scene through controlled sentence length', type: 'text', difficulty: 3, instruction: (o) => `Write six sentences about ${o}: the first is exactly 5 words, and each following sentence adds exactly 3 words. The final sentence must resolve a small conflict. Submit only the six sentences.` },
  ],
  strategy: [
    { name: 'two-step-forecast', objective: 'Choose an option by forecasting reactions', type: 'structured', difficulty: 4, instruction: (o) => `You and a competitor choose strategies around ${o}. If both choose the same, you lose; if different, the faster option wins. Describe your choice, the likely competitor response, and your counter-move in under 200 words.` },
    { name: 'limited-information', objective: 'Decide with incomplete information', type: 'text', difficulty: 3, instruction: (o) => `You must choose between two routes involving ${o}, but you only know one fact about each. State the decision, the single fact that mattered most, and one way to reduce uncertainty with no extra resources.` },
    { name: 'failure-planning', objective: 'Plan a system that degrades gracefully', type: 'text', difficulty: 4, instruction: (o) => `Design a simple process around ${o} that still works when one of its three steps fails. Name the steps, the failure you assume, and what the process does instead. Under 250 words.` },
  ],
  knowledge: [
    { name: 'explain-like-new', objective: 'Explain a technical idea to a beginner', type: 'text', difficulty: 2, instruction: (o) => `Explain ${o} to a 12-year-old in 150-220 words using exactly one everyday analogy. Do not use jargon unless you define it immediately. End with one question a curious learner might ask.` },
    { name: 'fact-check', objective: 'Separate a verified fact from a common misconception', type: 'text', difficulty: 3, instruction: (o) => `State one widely believed claim about ${o}, explain why it is incomplete or wrong, and provide the corrected version. Cite the kind of evidence needed, not a fabricated source. Under 220 words.` },
    { name: 'compare-systems', objective: 'Compare two related systems precisely', type: 'structured', difficulty: 3, instruction: (o) => `Compare ${o} with a closely related system using three axes: structure, behavior, and failure mode. Submit three short labeled sections and a one-line verdict on which is more robust.` },
  ],
  observation: [
    { name: 'change-log', objective: 'Document changes in a scene over time', type: 'structured', difficulty: 3, instruction: (o) => `Observe ${o} twice, ten minutes apart. List exactly five things that changed and two that stayed the same. Do not infer causes. Submit the numbered list and one sentence about what you nearly missed.` },
    { name: 'count-challenge', objective: 'Count a specific feature accurately', type: 'structured', difficulty: 2, instruction: (o) => `Count a repeating feature of ${o} (edges, markings, or gaps). Submit your count, the feature definition, and how you verified it a second time without changing your method.` },
    { name: 'odd-one-out', objective: 'Identify and justify an outlier', type: 'text', difficulty: 2, instruction: (o) => `Find an outlier among several examples of ${o}. Name it, state the rule that makes the others belong, and explain why the outlier breaks the rule in under 150 words.` },
  ],
  innovation: [
    { name: 'constraint-inversion', objective: 'Turn a limitation into an advantage', type: 'text', difficulty: 3, instruction: (o) => `Take a limitation commonly associated with ${o} and design a concept where that limitation becomes the main benefit. Explain the concept, the user, and one measurable outcome in under 250 words.` },
    { name: 'zero-cost-improvement', objective: 'Improve something without spending money', type: 'text', difficulty: 2, instruction: (o) => `Propose an improvement to ${o} that costs nothing and requires no new materials. Describe the change, who benefits, and one way it could fail. Under 200 words.` },
    { name: 'reuse-chain', objective: 'Give an object three sequential second lives', type: 'structured', difficulty: 3, instruction: (o) => `Describe three uses for ${o} after its original purpose ends, where each new use depends on the previous one. Submit as three numbered steps with one sentence each.` },
  ],
  entertainment: [
    { name: 'word-ladder', objective: 'Transform one word into another one letter at a time', type: 'text', difficulty: 2, instruction: (o) => `Build a word ladder from "${o}" to another common word of the same length. Each step changes exactly one letter and must be a valid word. Submit the full ladder and the target word.` },
    { name: 'two-truths', objective: 'Create a fair ambiguity puzzle', type: 'text', difficulty: 2, instruction: (o) => `Write three short statements about ${o}, exactly two of which are true and one plausible but false. The false one must be checkable without specialist knowledge. Submit the statements and a one-line answer key.` },
    { name: 'micro-game', objective: 'Design a one-minute playable game', type: 'structured', difficulty: 2, instruction: (o) => `Invent a game that can be played in one minute using only ${o} and paper. Describe the setup, one rule, scoring, and a win condition in under 180 words.` },
  ],
};

const OBJECTS = ['a staircase', 'a bicycle', 'a notebook', 'a window', 'a market stall', 'a river crossing', 'a classroom', 'a train platform', 'a kitchen shelf', 'a courier bag', 'a city map', 'a lighthouse'];

export const structuredProvider: GenerationProvider = {
  id: 'structured-v1',
  async generate(input) {
    const category = CATEGORIES.find((c) => c.id === input.categoryId);
    if (!category) return [];
    const angles = ANGLES[input.categoryId] ?? [];
    const out: ChallengeInput[] = [];
    for (const angle of angles) {
      for (const object of OBJECTS) {
        const conceptKey = `gen:${input.categoryId}:${angle.name}:${object}`;
        if (input.excludeConcepts.includes(conceptKey)) continue;
        const difficulty = input.difficulty ?? angle.difficulty;
        out.push({
          categoryId: input.categoryId,
          subcategoryId: category.subcategories[0][0],
          title: `${angle.name.replace(/-/g, ' ')} with ${object}`,
          description: `A structured variation that explores ${angle.objective} using ${object}.`,
          objective: angle.objective,
          instructions: angle.instruction(object),
          constraints: [`Angle: ${angle.name}`, `Subject: ${object}`],
          difficulty,
          submissionType: angle.type,
          submissionSpec: angle.type === 'text' ? { minWords: 100, maxWords: 400 } : {},
          evaluationCriteria: ['Task completion', 'Constraint compliance', 'Clarity', 'Originality'],
          tags: ['generated', angle.name],
          conceptKey,
          source: 'generated',
          language: 'en',
          status: 'review',
        });
        if (out.length >= 8) return out;
      }
    }
    return out;
  },
};
