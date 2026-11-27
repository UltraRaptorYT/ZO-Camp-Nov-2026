import { findRosterGroupByName } from "@/lib/group-rosters";

export type QuestionMapping = {
  cacheKey: string;
  question: string;
  guidance: string;
  groupNumber?: string;
  stationNumber?: string;
  clarification?: string;
};

const groupInfo: Record<string, { house: string; key: string }> = {
  "1": { house: "Gryffindor", key: "group-1" },
  "2": { house: "Slytherin", key: "group-2" },
  "3": { house: "Hufflepuff", key: "group-3" },
  "4": { house: "Ravenclaw", key: "group-4" },
};

function groupMapping(groupNumber: string): QuestionMapping {
  const group = groupInfo[groupNumber];
  return {
    cacheKey: `group-roster-${group.key}-v2`,
    question: `Who is in group ${groupNumber}, ${group.house}? Include the students and facilitators listed in the handbook.`,
    guidance: `Use the Activity Groupings roster for Group ${groupNumber} - ${group.house}. Keep the names and roles faithful to the handbook and cite the roster PDF page.`,
    groupNumber,
  };
}

function personGroupMapping(personName: string): QuestionMapping {
  const safeName = personName.trim().replace(/\s+/g, " ");
  const matchingGroup = findRosterGroupByName(safeName);
  return {
    cacheKey: `person-group-${safeName.toLowerCase()}-v2`,
    question: `Find ${safeName} in the handbook's Activity Groupings, identify their group and house, then list everyone in that group. If the name is not listed, say you could not find it.`,
    guidance: "Search the Activity Groupings roster pages for an exact, unique name. If multiple people match, ask for the full name. Do not infer a group from a partial or similar name. If there is one match, list that group's students and facilitators and cite the matching roster page.",
    ...(matchingGroup ? { groupNumber: matchingGroup } : {}),
  };
}

function stationMapping(stationNumber: string): QuestionMapping {
  return {
    cacheKey: `game-station-${stationNumber}-v1`,
    question: `Explain how to play station ${stationNumber}.`,
    guidance: "Use the dedicated station overview page and preserve its location, objective, rules, and scoring accurately.",
    stationNumber,
  };
}

export function mapHandbookQuestion(question: string, previousAnswer?: string): QuestionMapping | null {
  const normalized = question.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const stationMatch = normalized.match(/\bstation\s*([1-4])\b/)?.[1];
  const namedStation = /\bpotions? lab\b/.test(normalized) ? "2"
    : /\bowl post(?: express)?\b/.test(normalized) ? "3"
      : /\bchamber of shadows\b/.test(normalized) ? "4"
        : undefined;
  const stationScheduleQuestion = /\b(schedule|timetable|timesheet|timing|timeline|what time|when)\b/.test(normalized);
  const stationQuestion = Boolean(stationMatch || namedStation)
    && !stationScheduleQuestion
    && (/\b(how to play|how do i play|gameplay|rules|what happens|explain|tell me about|what is)\b/.test(normalized)
      || normalized === `station ${stationMatch}`
      || Boolean(namedStation));
  if (stationQuestion) return stationMapping(stationMatch ?? namedStation!);

  const isGroupPromptReply = previousAnswer?.toLowerCase().includes("reply with your name exactly as it appears in the handbook");
  const groupNumber = normalized.match(/\b(?:group|g)\s*([1-4])\b/)?.[1];
  const groupIntent = /\b(group|groups|roster|house|team|my group|in my group|who is in|who s in|members)\b/.test(normalized);
  if (groupNumber && groupIntent) return groupMapping(groupNumber);
  if (isGroupPromptReply && /^[1-4]$/.test(normalized)) return groupMapping(normalized);

  if (isGroupPromptReply) {
    const assertedName = question.match(/^\s*(?:my name is|i am|i'm|im)\s+(.+?)\s*$/i)?.[1];
    const nameReply = assertedName ?? question.match(/^\s*([a-z][a-z .'-]{0,48})\s*$/i)?.[1];
    const cleanedName = nameReply?.replace(/[.!?,]+$/, "").trim();
    if (cleanedName && !/^(?:i do not know|i don't know|unknown|not sure)$/i.test(cleanedName)) {
      return personGroupMapping(cleanedName);
    }
  }

  const asksNamedPersonGroup = question.match(/\b(?:what|which) group is ([a-z][a-z .'-]{1,48}) in\??$/i)?.[1]?.trim();
  if (asksNamedPersonGroup) return personGroupMapping(asksNamedPersonGroup.replace(/[.!?,]+$/, ""));

  const scheduleIntent = /\b(schedule|timetable|timesheet|timing|timeline|breakdown|what time|when does|when is)\b/.test(normalized);
  if (scheduleIntent) {
    const day = normalized.match(/\b(?:day|d)\s*([1-3])\b/)?.[1]
      ?? normalized.match(/\b(first|second|third) day\b/)?.[1]
      ?? normalized.match(/\b(?:27|28|29)\s*(?:nov|11)\b/)?.[0];
    const dayNumber = day === "first" || day === "27 nov" || day === "27 11" ? "1"
      : day === "second" || day === "28 nov" || day === "28 11" ? "2"
        : day === "third" || day === "29 nov" || day === "29 11" ? "3"
          : day;
    const dayLabel = dayNumber ? `Day ${dayNumber}` : "full camp";
    return {
      cacheKey: `camp-schedule-${dayNumber ?? "full"}-v1`,
      question: `Break down the ${dayLabel} timetable from the camp overview PDF${dayNumber ? ` for day ${dayNumber} of 27-29 November 2026` : " for 27-29 November 2026"}. List the time, activity, location, and duration when provided, in chronological order.`,
      guidance: "Use the file 2026-nov-zo-camp-overview-schedule-v5.pdf as the source for timetable details. Keep times exact, translate activity descriptions into clear English, include locations and durations where listed, and do not infer missing details. Cite the schedule PDF page.",
    };
  }

  const whoAmIGroupIntent = /\b(who is in my group|who s in my group|who are in my group|who in my group|what group am i in|which group am i in|find my group|my group)\b/.test(normalized);
  if (whoAmIGroupIntent) {
    const namedPerson = question.match(/\b(?:my name is|i am|i'm|im)\s+([a-z][a-z .'-]{1,48})/i)?.[1]?.trim();
    if (namedPerson) return personGroupMapping(namedPerson.replace(/[.!?,]+$/, ""));

    return {
      cacheKey: "group-identity-clarification-v1",
      question: "",
      guidance: "",
      clarification: "Tell me your name exactly as it appears in the handbook, or choose your group number. I'll look up the matching roster.",
    };
  }

  const mentionsHuss = /\bhuss(?:\s+huss){0,2}\b/.test(normalized);
  if (mentionsHuss) {
    return {
      cacheKey: "trend-huss-huss-huss-v1",
      question: 'What does "Huss Huss Huss" mean according to the handbook?',
      guidance: 'The handbook lists "Huss Huss Huss" under its TikTok Trending Videos section with a link, but does not explain the phrase. Say that clearly and do not guess its meaning or origin.',
    };
  }

  const mentionsPerson = /\b(kid|kids|child|children|student|students|participant|participants|camper|campers|someone|anyone|they|he|she)\b/.test(normalized);
  const mentionsLowMood = /\b(down|sad|upset|discouraged|demotivated|unmotivated|crying|homesick|low|withdrawn)\b/.test(normalized);
  if (mentionsPerson && mentionsLowMood) {
    return {
      cacheKey: "student-feeling-down-v1",
      question: "According to the handbook, how should facilitators support a student who is feeling down or discouraged?",
      guidance: "Use the handbook's Volunteer Roles and Positive Energy and Affirmation guidance: take care of the kids, encourage participation and positive energy, provide an emotionally safe space to share, encourage and thank them, and sit down to discuss strong negativity when it hinders progress. Give practical steps and do not invent clinical advice.",
    };
  }

  return null;
}
