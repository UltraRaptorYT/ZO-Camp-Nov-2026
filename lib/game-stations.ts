import type { HandbookAnswer } from "@/lib/answer";

const handbookFile = "ZO Nov'26 Camp Handbook.pdf";

const stationAnswers: Record<string, HandbookAnswer> = {
  "1": {
    text: [
      "**Station 1 - The Great Wizarding Race**",
      "**Location:** P5 大棚 (P5 shed)",
      "Guide your team through the grid, collecting as many treasures as possible while finding a short route to the exit.",
      "• Move in a line; only one person may occupy each grid space at a time.",
      "• No diagonal moves. Choose up to 2 tools per map, and you may retry.",
      "• Ranking is based on steps taken: 1st 15 points, 2nd 12, 3rd 9, 4th 6.",
      "• The top four teams receive 4, 3, 2, or 1 red tokens respectively.",
      "Source: PDF page 32.",
    ].join("\n"),
    citations: [{ fileName: handbookFile, pageNumber: 32 }],
  },
  "2": {
    text: [
      "**Station 2 - The Potions Lab**",
      "**Location:** Level 1 Canteen",
      "Each team gets Potion Request Cards describing a character’s condition and healing goal. Choose the matching ingredients and combine them in the correct order to brew the potion. Similar-looking ingredients can make the wrong potion, so check the request carefully.",
      "• Each correct heal earns 10 points.",
      "• 50 points earn 1 red token.",
      "Source: PDF page 35.",
    ].join("\n"),
    citations: [{ fileName: handbookFile, pageNumber: 35 }],
  },
  "3": {
    text: [
      "**Station 3 - Owl Post Express**",
      "**Location:** Level 2 Classroom",
      "One student enters as the deliveryman and delivers a magical letter. After delivering it, that student becomes the instructor; another student enters as the next deliveryman. The team tries to deliver as many letters as possible.",
      "• Correct delivery: +10 points.",
      "• Incorrect delivery: -10 points.",
      "• 10 points earn 1 red token.",
      "Source: PDF page 49.",
    ].join("\n"),
    citations: [{ fileName: handbookFile, pageNumber: 49 }],
  },
  "4": {
    text: [
      "**Station 4 - The Chamber of Shadows**",
      "**Location:** L2 Lecture Hall",
      "The team decodes a code using a symbol chart. Split into Speakers (2-3 in each of four sections) and 2 Solvers.",
      "• Speakers explain their symbols using their voices only; they cannot use their hands or other objects.",
      "• Solvers use the symbols to work out the code.",
      "• Speakers and Solvers must not show each other what they can see.",
      "Source: PDF page 54.",
    ].join("\n"),
    citations: [{ fileName: handbookFile, pageNumber: 54 }],
  },
};

export function answerWithGameStation(stationNumber: string): HandbookAnswer | null {
  return stationAnswers[stationNumber] ?? null;
}
