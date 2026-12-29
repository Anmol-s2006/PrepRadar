export function getBehaviorTag(question, selectedIdx, log) {
  const timeSec = Math.round((log?.timeSpentMs || 0) / 1000);
  const history = log?.optionHistory || [];
  const isAttempted = selectedIdx !== undefined;
  const isCorrect = selectedIdx === question.correctIndex;

  if (!isAttempted) {
    return timeSec >= 45 ? "Time Sink (Skipped)" : "Skipped";
  }
  if (!isCorrect && history.includes(question.correctIndex)) {
    return "Second-Guess Loss";
  }
  if (!isCorrect && timeSec >= 60) {
    return "Ego Trap";
  }
  if (!isCorrect && question.difficulty === "Easy" && timeSec <= 15) {
    return "Rushed Silly Error";
  }
  if (isCorrect && timeSec >= 60) {
    return "Slow Correct";
  }
  return isCorrect ? "Clean Hit" : "Concept Gap";
}

export function computeAnalytics(test, attempt) {
  let correct = 0;
  let wrong = 0;
  let unattempted = 0;
  let totalMarksLeftOnTable = 0;

  const sectionMap = {};
  test.sections.forEach((sec) => {
    sectionMap[sec] = {
      name: sec,
      shortName: sec
        .replace("Quantitative Aptitude", "Quant")
        .replace("General Awareness", "GA"),
      totalQuestions: 0,
      correct: 0,
      wrong: 0,
      unattempted: 0,
      score: 0,
      maxScore: 0,
      timeSec: 0,
      marksLeftOnTable: 0,
    };
  });

  const behaviorCounts = {};
  const topicLossMap = {};
  const notableMistakes = [];

  const questionRows = test.questions.map((q, index) => {
    const selected = attempt.answers[q.id];
    const log = attempt.telemetry[q.id] || {
      timeSpentMs: 0,
      visits: 0,
      optionHistory: [],
    };

    const isAttempted = selected !== undefined;
    const isCorrect = selected === q.correctIndex;
    const timeSec = Math.round((log.timeSpentMs || 0) / 1000);
    const switches = Math.max(0, (log.optionHistory?.length || 0) - 1);
    const tag = getBehaviorTag(q, selected, log);

    behaviorCounts[tag] = (behaviorCounts[tag] || 0) + 1;

    const sec = sectionMap[q.section];
    sec.totalQuestions += 1;
    sec.maxScore += test.positiveMarks;
    sec.timeSec += timeSec;

    let marksLost = 0;

    if (!isAttempted) {
      unattempted += 1;
      sec.unattempted += 1;
      if (q.difficulty === "Easy" || q.difficulty === "Medium") {
        marksLost = test.positiveMarks;
      }
    } else if (isCorrect) {
      correct += 1;
      sec.correct += 1;
      sec.score += test.positiveMarks;
    } else {
      wrong += 1;
      sec.wrong += 1;
      sec.score -= test.negativeMarks;
      marksLost = test.positiveMarks + test.negativeMarks;
    }

    if (marksLost > 0 && (q.difficulty === "Easy" || q.difficulty === "Medium")) {
      sec.marksLeftOnTable += marksLost;
      totalMarksLeftOnTable += marksLost;
    }

    if (!isCorrect) {
      const key = `${q.section} — ${q.topic}`;
      if (!topicLossMap[key]) {
        topicLossMap[key] = {
          section: q.section,
          topic: q.topic,
          missedCount: 0,
          marksLost: 0,
          tags: [],
        };
      }
      topicLossMap[key].missedCount += 1;
      topicLossMap[key].marksLost += isAttempted
        ? test.positiveMarks + test.negativeMarks
        : test.positiveMarks;
      topicLossMap[key].tags.push(tag);

      notableMistakes.push({
        qNum: index + 1,
        section: q.section,
        topic: q.topic,
        difficulty: q.difficulty,
        status: isAttempted ? "Wrong" : "Skipped",
        timeSec,
        switches,
        behaviorTag: tag,
        pickedOption: isAttempted ? q.options[selected] : "None",
        correctOption: q.options[q.correctIndex],
      });
    }

    return {
      index: index + 1,
      q,
      selected,
      isAttempted,
      isCorrect,
      timeSec,
      visits: log.visits || 0,
      switches,
      tag,
    };
  });

  const sections = Object.values(sectionMap).map((sec) => {
    const attempted = sec.correct + sec.wrong;
    const accuracy =
      attempted > 0 ? Math.round((sec.correct / attempted) * 100) : 0;
    const avgTimePerQ =
      sec.totalQuestions > 0 ? Math.round(sec.timeSec / sec.totalQuestions) : 0;

    return {
      ...sec,
      attempted,
      accuracy,
      avgTimePerQ,
    };
  });

  const score = correct * test.positiveMarks - wrong * test.negativeMarks;
  const maxScore = test.questions.length * test.positiveMarks;
  const attemptedTotal = correct + wrong;
  const accuracy =
    attemptedTotal > 0 ? Math.round((correct / attemptedTotal) * 100) : 0;

  const weakTopics = Object.values(topicLossMap).sort(
    (a, b) => b.marksLost - a.marksLost
  );

  // Compact payload sent to Gemini to keep token usage tiny
  const aiPayload = {
    exam: test.exam,
    testTitle: test.title,
    durationMinutes: test.durationMinutes,
    markingScheme: `+${test.positiveMarks} / -${test.negativeMarks}`,
    overall: {
      score,
      maxScore,
      accuracy,
      correct,
      wrong,
      unattempted,
      totalTimeUsedSec: attempt.totalTimeUsedSec,
      marksLeftOnTable: totalMarksLeftOnTable,
    },
    sections: sections.map((s) => ({
      name: s.name,
      score: s.score,
      maxScore: s.maxScore,
      accuracy: s.accuracy,
      correct: s.correct,
      wrong: s.wrong,
      unattempted: s.unattempted,
      timeSec: s.timeSec,
      avgTimePerQ: s.avgTimePerQ,
      marksLeftOnTable: s.marksLeftOnTable,
    })),
    behaviorSummary: behaviorCounts,
    weakTopics: weakTopics.slice(0, 6),
    topMistakes: notableMistakes
      .sort((a, b) => b.timeSec - a.timeSec)
      .slice(0, 6),
  };

  return {
    overall: aiPayload.overall,
    sections,
    behaviorCounts,
    weakTopics,
    questionRows,
    aiPayload,
  };
}