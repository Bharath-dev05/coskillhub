import { deduplicateEnrollments } from "c/coSkillHubEnrollmentUtils";

describe("deduplicateEnrollments", () => {
  it("keeps the most complete enrollment for each course", () => {
    const enrollments = [
      { id: "in-progress", courseId: "course-1", completion: 40, points: 2 },
      { id: "complete", courseId: "course-1", completion: 100, points: 4 },
      { id: "other", courseId: "course-2", completion: 0, points: 0 }
    ];

    expect(deduplicateEnrollments(enrollments)).toEqual([
      enrollments[1],
      enrollments[2]
    ]);
  });

  it("uses completion status and points to break completion ties", () => {
    const enrollments = [
      {
        id: "older",
        courseId: "course-1",
        completion: 80,
        status: "In Progress",
        points: 12
      },
      {
        id: "completed",
        courseId: "course-1",
        completion: 80,
        status: "Completed",
        points: 5
      },
      {
        id: "higher-points",
        courseId: "course-2",
        completion: 80,
        status: "In Progress",
        points: 14
      },
      {
        id: "lower-points",
        courseId: "course-2",
        completion: 80,
        status: "In Progress",
        points: 10
      }
    ];

    expect(deduplicateEnrollments(enrollments)).toEqual([
      enrollments[1],
      enrollments[2]
    ]);
  });

  it("preserves records without a course lookup", () => {
    const enrollment = { id: "orphan", completion: 0 };

    expect(deduplicateEnrollments([enrollment])).toEqual([enrollment]);
  });
});
