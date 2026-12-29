export const mockTests = [
  {
    id: "ssc-cgl-mini-1",
    title: "SSC CGL Tier-1 Mini Mock #1",
    exam: "SSC CGL",
    durationMinutes: 10,
    positiveMarks: 2,
    negativeMarks: 0.5,
    sections: [
      "Quantitative Aptitude",
      "Reasoning",
      "General Awareness",
      "English",
    ],
    questions: [
      {
        id: "q1",
        section: "Quantitative Aptitude",
        topic: "Algebraic Identities",
        difficulty: "Easy",
        question: "If x + 1/x = 5, what is the value of x² + 1/x²?",
        options: ["25", "23", "27", "21"],
        correctIndex: 1,
        explanation: "(x + 1/x)² = x² + 1/x² + 2, so x² + 1/x² = 5² - 2 = 23.",
      },
      {
        id: "q2",
        section: "Quantitative Aptitude",
        topic: "Profit & Loss",
        difficulty: "Medium",
        question:
          "A shopkeeper marks an item 40% above cost price and allows a 20% discount. What is his net profit percentage?",
        options: ["10%", "12%", "15%", "20%"],
        correctIndex: 1,
        explanation:
          "Let CP = 100. MP = 140. After 20% discount, SP = 140 × 0.8 = 112. Profit = 12%.",
      },
      {
        id: "q3",
        section: "Reasoning",
        topic: "Number Series",
        difficulty: "Easy",
        question: "Find the next term in the series: 3, 7, 15, 31, 63, ?",
        options: ["125", "126", "127", "129"],
        correctIndex: 2,
        explanation: "Each term follows (previous × 2) + 1. So 63 × 2 + 1 = 127.",
      },
      {
        id: "q4",
        section: "Reasoning",
        topic: "Coding-Decoding",
        difficulty: "Medium",
        question:
          "In a certain code, 'TRAIN' is written as 'USBJO'. How is 'PLANE' written in that code?",
        options: ["QMBOF", "QMBNF", "OKZMD", "QNBOG"],
        correctIndex: 0,
        explanation:
          "Every letter shifts forward by +1 in the alphabet: P→Q, L→M, A→B, N→O, E→F.",
      },
      {
        id: "q5",
        section: "General Awareness",
        topic: "Constitutional Writs",
        difficulty: "Medium",
        question:
          "Under which Article of the Indian Constitution can the Supreme Court issue writs to enforce Fundamental Rights?",
        options: ["Article 226", "Article 32", "Article 124", "Article 14"],
        correctIndex: 1,
        explanation:
          "Article 32 empowers the Supreme Court to issue writs (Article 226 is for High Courts).",
      },
      {
        id: "q6",
        section: "General Awareness",
        topic: "Modern History",
        difficulty: "Easy",
        question:
          "In which session of the Indian National Congress was 'Purna Swaraj' declared as the goal?",
        options: [
          "Calcutta Session, 1928",
          "Lahore Session, 1929",
          "Karachi Session, 1931",
          "Lucknow Session, 1916",
        ],
        correctIndex: 1,
        explanation:
          "The Lahore Session of December 1929, presided over by Jawaharlal Nehru, passed the Purna Swaraj resolution.",
      },
      {
        id: "q7",
        section: "English",
        topic: "Idioms & Phrases",
        difficulty: "Easy",
        question: "What does the idiom 'burn the midnight oil' mean?",
        options: [
          "Waste valuable resources",
          "Work or study late into the night",
          "Start an unnecessary argument",
          "Reveal a secret accidentally",
        ],
        correctIndex: 1,
        explanation:
          "'Burn the midnight oil' means working or studying late into the night.",
      },
      {
        id: "q8",
        section: "English",
        topic: "Error Spotting",
        difficulty: "Hard",
        question:
          "Identify the grammatically correct sentence among the following:",
        options: [
          "Neither the captain nor the players was ready.",
          "Neither the captain nor the players were ready.",
          "Neither the captain or the players were ready.",
          "Neither the players nor the captain were ready.",
        ],
        correctIndex: 1,
        explanation:
          "With 'neither...nor', the verb agrees with the nearest subject ('players' → plural 'were').",
      },
    ],
  },
];

export function getTestById(id) {
  return mockTests.find((test) => test.id === id);
}