import type { HandbookAnswer } from "@/lib/answer";

type GroupRoster = {
  number: string;
  house: string;
  pageNumber: number;
  facilitators: Array<{ role: string; name: string }>;
  disciplineMasters: string[];
  students: string[];
};

const handbookFile = "ZO Nov'26 Camp Handbook.pdf";

const rosters: Record<string, GroupRoster> = {
  "1": {
    number: "1", house: "Gryffindor", pageNumber: 7,
    facilitators: [
      { role: "Lead facilitator", name: "Serene Ong" },
      { role: "Lead facilitator", name: "Shyan Hoe" },
      { role: "2nd lead facilitator", name: "Rae Tan" },
      { role: "3rd lead facilitator", name: "Dennis Loke" },
      { role: "Admin welfare", name: "Soh Hongbin (until 28 Nov evening)" },
      { role: "Admin welfare", name: "Samanya Ho" },
    ],
    disciplineMasters: ["Tan Rui Lin", "Hayley Clarke"],
    students: ["Owein", "Zhi Le", "Zephyr", "Chalmers", "Jeremy", "Yizong", "Trina", "Nikki", "Ee Cheer", "Jovin", "Averie", "Yee Rui"],
  },
  "2": {
    number: "2", house: "Slytherin", pageNumber: 8,
    facilitators: [
      { role: "Lead facilitator", name: "Ang Zi Hui" },
      { role: "Lead facilitator", name: "Goh Sihui" },
      { role: "2nd lead facilitator", name: "Leslie Ho" },
      { role: "2nd lead facilitator", name: "Bu Bingyang" },
      { role: "3rd lead facilitator", name: "Cheng Yu Ern" },
      { role: "Admin welfare", name: "Anslea Tan" },
      { role: "Admin welfare", name: "Andre Goh (until 28 Nov evening)" },
    ],
    disciplineMasters: ["Eng Ghim Huang"],
    students: ["Xiang Lin", "Zi Han", "Giselle", "Dennis Khor", "Hao Qian", "Felix", "Doyxon", "Hongkai", "Yuzhe", "Brayden", "Hugo", "Lee Hao"],
  },
  "3": {
    number: "3", house: "Hufflepuff", pageNumber: 9,
    facilitators: [
      { role: "Lead facilitator", name: "Low Liming" },
      { role: "2nd lead facilitator", name: "Ching Hui" },
      { role: "2nd lead facilitator", name: "Sih Chee Seng" },
      { role: "3rd lead facilitator", name: "Sylvia Lim" },
      { role: "Admin welfare", name: "Jayne Tan" },
    ],
    disciplineMasters: ["Angeline Liu", "Wang Yu Xuan"],
    students: ["Sheryl", "Zhi Rui", "Delight", "Zi Lin", "Jayden", "Song Cheng", "Ng Jing Jie", "Yu Zhi", "Che Yik", "Jing Rui", "Edric", "Lucas Ng"],
  },
  "4": {
    number: "4", house: "Ravenclaw", pageNumber: 10,
    facilitators: [
      { role: "Lead facilitator", name: "Jess Tan" },
      { role: "2nd lead facilitator", name: "Coral Ng" },
      { role: "2nd lead facilitator", name: "Yvonne Goh" },
      { role: "3rd lead facilitator", name: "Careen Chia" },
      { role: "3rd lead facilitator", name: "Wendy Lee" },
      { role: "Admin welfare", name: "Brenda Ng" },
    ],
    disciplineMasters: ["Toh Jing Jie", "Suan Shimin"],
    students: ["Shu Mei", "Kerynn", "Celeste", "Mei Qi", "Wei Ling", "Coen", "Ryker", "Yicheng", "Wei Hao", "Aiden", "Dane", "Lukas Wang"],
  },
};

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function findRosterGroupByName(name: string): string | undefined {
  const normalizedName = normalizeName(name);
  const matches = Object.values(rosters).filter((roster) => [
    ...roster.facilitators.map(({ name: memberName }) => memberName),
    ...roster.disciplineMasters,
    ...roster.students,
  ].some((memberName) => normalizeName(memberName) === normalizedName));
  return matches.length === 1 ? matches[0].number : undefined;
}

export function answerWithGroupRoster(groupNumber: string): HandbookAnswer | null {
  const roster = rosters[groupNumber];
  if (!roster) return null;

  const lines = [
    `**Group ${roster.number} - ${roster.house}**`,
    `**Facilitators (${roster.facilitators.length})**`,
    ...roster.facilitators.map(({ role, name }) => `• ${role}: ${name}`),
    `**Discipline masters (${roster.disciplineMasters.length})**`,
    ...roster.disciplineMasters.map((name) => `• ${name}`),
    `**Students (${roster.students.length})**`,
    ...roster.students.map((name) => `• ${name}`),
    `Source: ${handbookFile}, PDF page ${roster.pageNumber}.`,
  ];

  return {
    text: lines.join("\n"),
    citations: [{ fileName: handbookFile, pageNumber: roster.pageNumber }],
  };
}
