function getEnrollmentRank(enrollment) {
  const completion = Number(enrollment.completion) || 0;
  const completed =
    enrollment.status === "Completed" || completion >= 100 ? 1 : 0;
  const points = Number(enrollment.points) || 0;
  const enrolledDate = enrollment.enrolledDate || "";

  return [completion, completed, points, enrolledDate];
}

function isPreferredEnrollment(candidate, current) {
  const candidateRank = getEnrollmentRank(candidate);
  const currentRank = getEnrollmentRank(current);

  for (let index = 0; index < candidateRank.length; index += 1) {
    if (candidateRank[index] !== currentRank[index]) {
      return candidateRank[index] > currentRank[index];
    }
  }

  return false;
}

export function deduplicateEnrollments(enrollments) {
  const bestByCourse = new Map();
  const enrollmentsWithoutCourse = [];

  for (const enrollment of enrollments) {
    if (!enrollment.courseId) {
      enrollmentsWithoutCourse.push(enrollment);
      continue;
    }

    const current = bestByCourse.get(enrollment.courseId);
    if (!current || isPreferredEnrollment(enrollment, current)) {
      bestByCourse.set(enrollment.courseId, enrollment);
    }
  }

  return [...bestByCourse.values(), ...enrollmentsWithoutCourse];
}
