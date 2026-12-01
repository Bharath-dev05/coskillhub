import { LightningElement, wire } from "lwc";
import { gql, graphql, refreshGraphQL } from "lightning/graphql";
import { CurrentPageReference, NavigationMixin } from "lightning/navigation";
import {
  createRecord,
  deleteRecord,
  notifyRecordUpdateAvailable,
  updateRecord
} from "lightning/uiRecordApi";
import USER_ID from "@salesforce/user/Id";
import { deduplicateEnrollments } from "c/coSkillHubEnrollmentUtils";

const DEFAULT_YOUTUBE_EMBED_URL =
  "https://www.youtube.com/embed/KhFNNYiYiuE?si=n_Z6hGVh01EpYSQn";

export default class CoSkillHubModulePlayer extends NavigationMixin(
  LightningElement
) {
  // Track route IDs, learner records, quiz state, notes, and pending actions.
  userId = USER_ID;
  courseId = null;
  moduleId = null;
  learnerProfileId = null;
  enrollment = null;
  enrollments = [];
  modules = [];
  moduleProgressList = [];
  notes = [];
  quiz = null;
  questions = [];
  quizAttempts = [];
  quizResponses = [];
  optimisticallyCompletedModuleIds = [];

  selectedAnswers = {};
  currentQuestionIndex = 0;
  noteTitle = "";
  noteContent = "";
  isBusy = false;
  isCompletingModule = false;
  isSubmittingQuiz = false;
  isSavingNote = false;
  isDeletingNote = false;
  toastMessage = "";
  toastType = "";
  isQuizReviewVisible = false;
  hasResolvedProfile = false;
  hasResolvedModuleLookup = false;
  hasLoadedModules = false;
  hasResolvedEnrollment = false;
  hasResolvedProgress = false;
  hasResolvedQuiz = false;
  hasResolvedQuestions = false;
  hasResolvedAttempts = false;
  hasResolvedResponses = false;
  quizAttemptsLoadFailed = false;

  wiredProgressResult;
  wiredNotesResult;
  wiredAttemptsResult;
  wiredResponsesResult;
  wiredEnrollmentResult;

  @wire(CurrentPageReference)
  // Reset module-specific state whenever navigation selects another module.
  handlePageRef(pageRef) {
    const state = pageRef?.state;
    if (!state) {
      return;
    }

    const moduleId = state.c__moduleId || state.moduleId || null;
    const courseId =
      state.c__courseId || state.courseId || this.courseId || null;
    const courseChanged = courseId !== this.courseId;
    const moduleChanged = moduleId !== this.moduleId;
    if (moduleChanged || courseChanged) {
      this.courseId = courseId;
      this.moduleId = moduleId;
      this.hasResolvedModuleLookup = Boolean(courseId);
      if (courseChanged) {
        this.enrollment = null;
        this.enrollments = [];
        this.modules = [];
        this.moduleProgressList = [];
        this.hasLoadedModules = false;
        this.hasResolvedEnrollment = false;
        this.hasResolvedProgress = false;
      }
      if (moduleChanged) {
        this.notes = [];
        this.quiz = null;
        this.questions = [];
        this.quizAttempts = [];
        this.quizResponses = [];
        this.currentQuestionIndex = 0;
        this.selectedAnswers = {};
        this.isQuizReviewVisible = false;
        this.hasResolvedQuiz = false;
        this.hasResolvedQuestions = false;
        this.hasResolvedAttempts = false;
        this.hasResolvedResponses = false;
        this.quizAttemptsLoadFailed = false;
      }
      this.clearAlerts();
    }
  }

  // Manage consistent, accessible success and error messages.
  clearAlerts() {
    this.toastMessage = "";
    this.toastType = "";
  }

  showError(error, fallbackMessage) {
    const message =
      error?.body?.output?.errors?.[0]?.message ||
      error?.body?.message ||
      error?.message ||
      fallbackMessage;
    this.showToast("error", message);
  }

  showSuccess(message) {
    this.showToast("success", message);
  }

  showToast(type, message) {
    this.toastType = type;
    this.toastMessage = message;
  }

  get toastClass() {
    return `toast-pill toast-${this.toastType}`;
  }

  get toastIconName() {
    return this.toastType === "error" ? "utility:error" : "utility:success";
  }

  get toastRole() {
    return this.toastType === "error" ? "alert" : "status";
  }

  @wire(graphql, {
    query: gql`
      query GetLearnerProfileByOwner($userId: ID!) {
        uiapi {
          query {
            LMS_Learner_Profile__c(
              where: { OwnerId: { eq: $userId } }
              first: 1
            ) {
              edges {
                node {
                  Id
                }
              }
            }
          }
        }
      }
    `,
    variables: "$profileVars"
  })
  // Resolve the signed-in learner's LMS profile.
  wiredProfile({ data, errors }) {
    try {
      if (data) {
        const edges = data.uiapi.query.LMS_Learner_Profile__c.edges;
        this.learnerProfileId = edges.length > 0 ? edges[0].node.Id : null;
      } else if (errors?.length) {
        this.showError(errors[0], "Unable to load your learner profile.");
      }
    } catch (error) {
      this.showError(error, "Unable to load your learner profile.");
    } finally {
      if (data || errors?.length) {
        this.hasResolvedProfile = true;
      }
    }
  }

  get profileVars() {
    return { userId: this.userId };
  }

  @wire(graphql, {
    query: gql`
      query GetSingleModuleCourse($moduleId: ID) {
        uiapi {
          query {
            LMS_Module__c(where: { Id: { eq: $moduleId } }, first: 1) {
              edges {
                node {
                  Id
                  Course__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$moduleLookupVars"
  })
  // Look up a module's parent course when the URL contains no course ID.
  wiredSingleModule({ data, errors }) {
    try {
      if (data) {
        const edge = data.uiapi.query.LMS_Module__c.edges[0];
        if (!this.courseId) {
          this.courseId = edge?.node.Course__c?.value || null;
        }
      } else if (errors?.length) {
        this.showError(errors[0], "Unable to determine the module's course.");
      }
    } catch (error) {
      this.showError(error, "Unable to determine the module's course.");
    } finally {
      if (data || errors?.length) {
        this.hasResolvedModuleLookup = true;
      }
    }
  }

  get moduleLookupVars() {
    return { moduleId: this.moduleId };
  }

  @wire(graphql, {
    query: gql`
      query GetCourseModules($courseId: ID) {
        uiapi {
          query {
            LMS_Module__c(
              where: {
                Course__c: { eq: $courseId }
                Is_Active__c: { eq: true }
              }
              orderBy: { Module_Order__c: { order: ASC } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                  Module_Order__c {
                    value
                  }
                  Module_Description__c {
                    value
                  }
                  Learning_Content__c {
                    value
                  }
                  Estimated_Duration__c {
                    value
                  }
                  Video_URL__c {
                    value
                  }
                  Reference_URL__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$courseVars"
  })
  // Load ordered active modules and their lesson content.
  wiredModules({ data, errors }) {
    try {
      if (data) {
        this.modules = data.uiapi.query.LMS_Module__c.edges.map((edge) => ({
          id: edge.node.Id,
          name: edge.node.Name.value,
          order: edge.node.Module_Order__c?.value ?? 0,
          description: edge.node.Module_Description__c?.value || "",
          content: edge.node.Learning_Content__c?.value || "",
          duration: edge.node.Estimated_Duration__c?.value ?? 0,
          videoUrl: edge.node.Video_URL__c?.value || null,
          referenceUrl: edge.node.Reference_URL__c?.value || null
        }));
      } else if (errors?.length) {
        this.showError(errors[0], "Unable to load course modules.");
      }
    } catch (error) {
      this.showError(error, "Unable to load course modules.");
    } finally {
      if (data || errors?.length) {
        this.hasLoadedModules = Boolean(this.courseId);
      }
    }
  }

  get courseVars() {
    return { courseId: this.courseId };
  }

  @wire(graphql, {
    query: gql`
      query GetEnrollment($profileId: ID, $courseId: ID) {
        uiapi {
          query {
            LMS_Enrollment__c(
              where: {
                Learner_Profile__c: { eq: $profileId }
                Course__c: { eq: $courseId }
              }
              orderBy: { Completion_Percentage__c: { order: DESC } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Course__c {
                    value
                  }
                  Enrollment_Date__c {
                    value
                  }
                  Enrollment_Status__c {
                    value
                  }
                  Completion_Percentage__c {
                    value
                  }
                  Total_Points__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$enrollmentVars"
  })
  // Load the learner's enrollment for the current course.
  wiredEnrollment(result) {
    this.wiredEnrollmentResult = result;
    const { data, errors } = result;
    try {
      if (data) {
        this.enrollments = deduplicateEnrollments(
          data.uiapi.query.LMS_Enrollment__c.edges.map((edge) => ({
            id: edge.node.Id,
            courseId: edge.node.Course__c?.value,
            enrolledDate: edge.node.Enrollment_Date__c?.value || "",
            status: edge.node.Enrollment_Status__c?.value || "In Progress",
            completion: edge.node.Completion_Percentage__c?.value ?? 0,
            points: edge.node.Total_Points__c?.value ?? 0
          }))
        );
        this.enrollment =
          this.enrollments.find((item) => item.courseId === this.courseId) ||
          null;
      } else if (errors?.length) {
        this.showError(errors[0], "Unable to load your course enrollment.");
      }
    } catch (error) {
      this.showError(error, "Unable to load your course enrollment.");
    } finally {
      if (data || errors?.length) {
        this.hasResolvedEnrollment = Boolean(this.learnerProfileId);
      }
    }
  }

  get enrollmentVars() {
    return {
      profileId: this.learnerProfileId,
      courseId: this.courseId
    };
  }

  @wire(graphql, {
    query: gql`
      query GetModuleProgress($enrollmentId: ID) {
        uiapi {
          query {
            LMS_Module_Progress__c(
              where: { Enrollment__c: { eq: $enrollmentId } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Module__c {
                    value
                  }
                  Progress_Status__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$progressVars"
  })
  // Load completion status for modules in the active enrollment.
  wiredProgress(result) {
    this.wiredProgressResult = result;
    try {
      if (result.data) {
        this.moduleProgressList =
          result.data.uiapi.query.LMS_Module_Progress__c.edges.map((edge) => ({
            id: edge.node.Id,
            moduleId: edge.node.Module__c?.value,
            status: edge.node.Progress_Status__c?.value || "Not Started"
          }));
      } else if (result.errors?.length) {
        this.showError(result.errors[0], "Unable to load module progress.");
      }
    } catch (error) {
      this.showError(error, "Unable to load module progress.");
    } finally {
      if (result.data || result.errors?.length) {
        this.hasResolvedProgress = Boolean(this.learnerProfileId);
      }
    }
  }

  get progressVars() {
    return { enrollmentId: this.enrollment?.id || null };
  }

  @wire(graphql, {
    query: gql`
      query GetModuleNotes($profileId: ID, $moduleId: ID) {
        uiapi {
          query {
            LMS_Learner_Note__c(
              where: {
                Learner_Profile__c: { eq: $profileId }
                Module__c: { eq: $moduleId }
              }
              first: 50
            ) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                  Note_Content__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$noteVars"
  })
  // Load the learner's private notes for the current module.
  wiredNotes(result) {
    this.wiredNotesResult = result;
    try {
      if (result.data) {
        this.notes = result.data.uiapi.query.LMS_Learner_Note__c.edges.map(
          (edge) => ({
            id: edge.node.Id,
            title: edge.node.Name.value,
            content: edge.node.Note_Content__c?.value || ""
          })
        );
      } else if (result.errors?.length) {
        this.showError(result.errors[0], "Unable to load your notes.");
      }
    } catch (error) {
      this.showError(error, "Unable to load your notes.");
    }
  }

  get noteVars() {
    return {
      profileId: this.learnerProfileId,
      moduleId: this.moduleId
    };
  }

  @wire(graphql, {
    query: gql`
      query GetModuleQuiz($moduleId: ID) {
        uiapi {
          query {
            LMS_Quiz__c(
              where: {
                Module__c: { eq: $moduleId }
                Is_Active__c: { eq: true }
              }
              first: 1
            ) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                  Quiz_Description__c {
                    value
                  }
                  Passing_Percentage__c {
                    value
                  }
                  Total_Points__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$moduleVars"
  })
  // Load the active quiz and passing threshold for the current module.
  wiredQuiz({ data, errors }) {
    try {
      if (data) {
        const edges = data.uiapi.query.LMS_Quiz__c.edges;
        const nextQuizId = edges.length > 0 ? edges[0].node.Id : null;
        if (nextQuizId !== this.quiz?.id) {
          this.quizAttempts = [];
          this.quizResponses = [];
          this.isQuizReviewVisible = false;
          this.hasResolvedAttempts = !nextQuizId;
          this.hasResolvedResponses = !nextQuizId;
          this.quizAttemptsLoadFailed = false;
        }
        if (edges.length > 0) {
          const node = edges[0].node;
          this.quiz = {
            id: node.Id,
            name: node.Name.value,
            description: node.Quiz_Description__c?.value || "",
            passingPct: node.Passing_Percentage__c?.value ?? 70,
            totalPoints: node.Total_Points__c?.value ?? 0
          };
        } else {
          this.quiz = null;
          this.questions = [];
          this.quizAttempts = [];
          this.hasResolvedQuestions = true;
        }
      } else if (errors?.length) {
        this.showError(errors[0], "Unable to load the module quiz.");
        this.hasResolvedQuestions = true;
      }
    } catch (error) {
      this.showError(error, "Unable to load the module quiz.");
      this.hasResolvedQuestions = true;
    } finally {
      if (data || errors?.length) {
        this.hasResolvedQuiz = true;
      }
    }
  }

  get moduleVars() {
    return { moduleId: this.moduleId };
  }

  @wire(graphql, {
    query: gql`
      query GetQuizQuestions($quizId: ID) {
        uiapi {
          query {
            LMS_Quiz_Question__c(
              where: { Quiz__c: { eq: $quizId }, Is_Active__c: { eq: true } }
              orderBy: { Question_Order__c: { order: ASC } }
              first: 50
            ) {
              edges {
                node {
                  Id
                  Question_Order__c {
                    value
                  }
                  Question_Text__c {
                    value
                  }
                  Option_A__c {
                    value
                  }
                  Option_B__c {
                    value
                  }
                  Option_C__c {
                    value
                  }
                  Option_D__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$quizVars"
  })
  // Load active question text and options; correct keys stay server-side.
  wiredQuestions({ data, errors }) {
    try {
      if (data) {
        this.questions = data.uiapi.query.LMS_Quiz_Question__c.edges.map(
          (edge) => ({
            id: edge.node.Id,
            order: edge.node.Question_Order__c?.value ?? 0,
            text: edge.node.Question_Text__c?.value || "",
            options: [
              { key: "A", label: edge.node.Option_A__c?.value },
              { key: "B", label: edge.node.Option_B__c?.value },
              { key: "C", label: edge.node.Option_C__c?.value },
              { key: "D", label: edge.node.Option_D__c?.value }
            ].filter((option) => option.label)
          })
        );
        this.currentQuestionIndex = Math.min(
          this.currentQuestionIndex,
          Math.max(0, this.questions.length - 1)
        );
      } else if (errors?.length) {
        this.showError(errors[0], "Unable to load quiz questions.");
      }
    } catch (error) {
      this.showError(error, "Unable to load quiz questions.");
    } finally {
      if (data || errors?.length) {
        this.hasResolvedQuestions = true;
      }
    }
  }

  get quizVars() {
    return { quizId: this.quiz?.id || null };
  }

  @wire(graphql, {
    query: gql`
      query GetQuizAttempts($profileId: ID, $quizId: ID) {
        uiapi {
          query {
            LMS_Quiz_Attempt__c(
              where: {
                Enrollment__r: { Learner_Profile__c: { eq: $profileId } }
                Quiz__c: { eq: $quizId }
              }
              orderBy: { Attempt_Date__c: { order: DESC } }
              first: 1
            ) {
              edges {
                node {
                  Id
                  Attempt_Sequence__c {
                    value
                  }
                  Total_Possible_Points__c {
                    value
                  }
                  Attempt_Status__c {
                    value
                  }
                  Correct_Answers__c {
                    value
                  }
                  Incorrect_Answers__c {
                    value
                  }
                  Score__c {
                    value
                  }
                  Score_Percentage__c {
                    value
                  }
                  Is_Passed__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$attemptVars"
  })
  // Find the learner's latest attempt to lock repeat submissions or show results.
  wiredAttempts(result) {
    this.wiredAttemptsResult = result;
    try {
      if (result.data) {
        this.quizAttempts =
          result.data.uiapi.query.LMS_Quiz_Attempt__c.edges.map((edge) => ({
            id: edge.node.Id,
            sequence: edge.node.Attempt_Sequence__c?.value ?? 1,
            status: edge.node.Attempt_Status__c?.value || "",
            correct: edge.node.Correct_Answers__c?.value ?? 0,
            incorrect: edge.node.Incorrect_Answers__c?.value ?? 0,
            score: edge.node.Score__c?.value ?? 0,
            scorePct: edge.node.Score_Percentage__c?.value ?? 0,
            totalPoints: edge.node.Total_Possible_Points__c?.value ?? 0,
            isPassed: edge.node.Is_Passed__c?.value || false
          }));
        this.isQuizReviewVisible = this.quizAttempts[0]?.status === "Evaluated";
        this.hasResolvedResponses = !this.isQuizReviewVisible;
        this.quizAttemptsLoadFailed = false;
      } else if (result.errors?.length) {
        this.showError(result.errors[0], "Unable to load your quiz attempts.");
        this.quizAttemptsLoadFailed = true;
      }
    } catch (error) {
      this.showError(error, "Unable to load your quiz attempts.");
      this.quizAttemptsLoadFailed = true;
    } finally {
      if (result.data || result.errors?.length) {
        this.hasResolvedAttempts = true;
      }
    }
  }

  get attemptVars() {
    return {
      profileId: this.learnerProfileId,
      quizId: this.quiz?.id || null
    };
  }

  @wire(graphql, {
    query: gql`
      query GetQuizResponses($attemptId: ID) {
        uiapi {
          query {
            LMS_Quiz_Response__c(
              where: { Quiz_Attempt__c: { eq: $attemptId } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Quiz_Question__c {
                    value
                  }
                  Selected_Answer__c {
                    value
                  }
                  Selected_Answer_Text__c {
                    value
                  }
                  Correct_Answer_Key__c {
                    value
                  }
                  Is_Correct__c {
                    value
                  }
                  Points_Awarded__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$responseVars"
  })
  // Load graded responses and answer keys for the post-submission review.
  wiredResponses(result) {
    this.wiredResponsesResult = result;
    try {
      if (result.data) {
        this.quizResponses =
          result.data.uiapi.query.LMS_Quiz_Response__c.edges.map((edge) => ({
            id: edge.node.Id,
            questionId: edge.node.Quiz_Question__c?.value,
            selectedAnswer: edge.node.Selected_Answer__c?.value || "",
            selectedAnswerText: edge.node.Selected_Answer_Text__c?.value || "",
            correctAnswerKey: edge.node.Correct_Answer_Key__c?.value || "",
            isCorrect: edge.node.Is_Correct__c?.value || false,
            pointsAwarded: edge.node.Points_Awarded__c?.value ?? 0
          }));
      } else if (result.errors?.length) {
        this.showError(
          result.errors[0],
          "Unable to load your graded quiz responses. Check learner read access to Correct_Answer_Key__c."
        );
      }
    } catch (error) {
      this.showError(
        error,
        "Unable to load your graded quiz responses. Check learner read access to Correct_Answer_Key__c."
      );
    } finally {
      if (result.data || result.errors?.length) {
        this.hasResolvedResponses = true;
      }
    }
  }

  // Supply wire variables and derive loading, review, and navigation state.
  get responseVars() {
    return { attemptId: this.latestAttempt?.id || null };
  }

  get currentModule() {
    return this.modules.find((module) => module.id === this.moduleId) || null;
  }

  get isInitialLoading() {
    if (!this.moduleId) {
      return false;
    }

    if (!this.courseId) {
      return !this.hasResolvedModuleLookup;
    }

    return !this.hasLoadedModules;
  }

  get isActionDataLoading() {
    return (
      !this.hasResolvedProfile ||
      (Boolean(this.learnerProfileId) &&
        (!this.hasResolvedEnrollment || !this.hasResolvedProgress))
    );
  }

  get busyLabel() {
    if (this.isCompletingModule) {
      return "Saving your progress...";
    }
    if (this.isSubmittingQuiz) {
      return "Submitting your quiz...";
    }
    if (this.isSavingNote) {
      return "Saving your note...";
    }
    return "Deleting your note...";
  }

  get isQuizLoading() {
    return Boolean(
      this.moduleId &&
      this.currentModule &&
      (!this.hasResolvedQuiz ||
        (this.quiz &&
          (!this.hasResolvedQuestions || !this.hasResolvedAttempts)))
    );
  }

  get isQuizReviewLoading() {
    return Boolean(
      this.latestAttempt?.status === "Evaluated" &&
      this.isQuizReviewVisible &&
      !this.hasResolvedResponses
    );
  }

  get isQuizGrading() {
    return Boolean(
      this.latestAttempt && this.latestAttempt.status !== "Evaluated"
    );
  }

  get isQuizSubmissionDisabled() {
    return (
      this.isBusy ||
      this.isQuizGrading ||
      this.isInitialLoading ||
      this.isActionDataLoading ||
      !this.hasResolvedAttempts ||
      this.quizAttemptsLoadFailed ||
      this.hasQuizAttempt
    );
  }

  get disableCompleteButton() {
    return (
      this.isBusy ||
      this.isInitialLoading ||
      this.isActionDataLoading ||
      this.isCurrentModuleCompleted
    );
  }

  get completeButtonLabel() {
    if (this.isCurrentModuleCompleted) {
      return "Completed";
    }
    if (this.isCompletingModule) {
      return "Completing...";
    }
    return this.isActionDataLoading
      ? "Loading progress..."
      : "Mark as Complete";
  }

  get submitQuizButtonLabel() {
    return this.isSubmittingQuiz ? "Submitting..." : "Submit Quiz";
  }

  get saveNoteButtonLabel() {
    return this.isSavingNote ? "Saving..." : "Save Note";
  }

  get deleteNoteButtonLabel() {
    return this.isDeletingNote ? "Deleting..." : "Delete";
  }

  get showQuizQuestions() {
    return this.hasResolvedAttempts && !this.hasQuizAttempt;
  }

  get hasQuizAttempt() {
    return this.quizAttempts.length > 0;
  }

  get quizReviewRows() {
    return this.quizResponses
      .map((response) => {
        const question = this.questions.find(
          (item) => item.id === response.questionId
        );
        const selectedOption = question?.options.find(
          (option) => option.key === response.selectedAnswer
        );
        const correctOption = question?.options.find(
          (option) => option.key === response.correctAnswerKey
        );

        return {
          ...response,
          questionOrder: question?.order ?? 0,
          questionText: question?.text || "Quiz question",
          answerText:
            response.selectedAnswerText ||
            selectedOption?.label ||
            response.selectedAnswer,
          correctAnswerText:
            correctOption?.label || response.correctAnswerKey || "Unavailable",
          resultLabel: response.isCorrect ? "Correct" : "Incorrect",
          resultIcon: response.isCorrect ? "utility:success" : "utility:error",
          resultClass: response.isCorrect
            ? "review-result correct"
            : "review-result incorrect"
        };
      })
      .sort((left, right) => left.questionOrder - right.questionOrder);
  }

  get hasQuizReviewRows() {
    return this.quizReviewRows.length > 0;
  }

  // Convert supported HTTPS YouTube URLs into safe embed URLs.
  toEmbedUrl(rawUrl) {
    if (!rawUrl) {
      return null;
    }

    let url;
    try {
      url = new URL(rawUrl.trim().replace(/&amp;/gi, "&"));
    } catch {
      return null;
    }

    if (url.protocol !== "https:") {
      return null;
    }

    const host = url.hostname.toLowerCase();
    const youtubeHosts = [
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "youtu.be",
      "www.youtube-nocookie.com"
    ];
    if (!youtubeHosts.includes(host)) {
      return null;
    }

    let videoId = "";
    if (host === "youtu.be") {
      videoId = url.pathname.split("/").filter(Boolean)[0] || "";
    } else {
      const pathParts = url.pathname.split("/").filter(Boolean);
      if (pathParts[0] === "watch") {
        videoId = url.searchParams.get("v") || "";
      } else if (["embed", "shorts", "live"].includes(pathParts[0])) {
        videoId = pathParts[1] || "";
      }
    }

    if (!videoId && (url.pathname === "/" || url.pathname === "")) {
      return DEFAULT_YOUTUBE_EMBED_URL;
    }
    if (!/^[\w-]{11}$/.test(videoId)) {
      return null;
    }
    if (videoId === "KhFNNYiYiuE") {
      return DEFAULT_YOUTUBE_EMBED_URL;
    }
    const embedUrl = new URL(`https://www.youtube.com/embed/${videoId}`);
    const si = url.searchParams.get("si");
    if (si) {
      embedUrl.searchParams.set("si", si);
    }
    return embedUrl.href;
  }

  // Accept only well-formed HTTPS image URLs for lesson content.
  toOnlineImageUrl(rawUrl) {
    if (!rawUrl) {
      return null;
    }

    try {
      const url = new URL(rawUrl.trim().replace(/&amp;/gi, "&"));
      return url.protocol === "https:" && url.hostname ? url.href : null;
    } catch {
      return null;
    }
  }

  get topVideoEmbedUrl() {
    return this.toEmbedUrl(this.currentModule?.videoUrl);
  }

  // Split rich lesson content into text, image, and video blocks for rendering.
  get lessonContentBlocks() {
    const raw = this.currentModule?.content || "";
    if (!raw.trim()) {
      return [
        {
          key: "empty-0",
          isText: true,
          html: "<p>Lesson content has not been added to this module yet.</p>"
        }
      ];
    }

    const tokenRegex =
      /(\[VIDEO:\s*[^\]]+\]|\[IMAGE:\s*[^\]]+\]|<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>|<img\b[^>]*\/?>)/gi;
    const parts = raw.split(tokenRegex).filter((part) => part.trim());

    return parts.map((part, index) => {
      const trimmed = part.trim();
      const key = `content-${index}`;
      const isVideoToken = /^\[VIDEO:/i.test(trimmed);
      const isVideoFrame = /^<iframe\b/i.test(trimmed);

      if (isVideoToken || isVideoFrame) {
        const url = isVideoToken
          ? trimmed
              .replace(/^\[VIDEO:\s*/i, "")
              .replace(/\]$/, "")
              .trim()
          : trimmed.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
        const embedUrl = this.toEmbedUrl(url);
        return embedUrl
          ? { key, isVideo: true, embedUrl }
          : {
              key,
              isText: true,
              html: "<p>Video unavailable. Use a valid HTTPS YouTube URL.</p>"
            };
      }

      const isImageToken = /^\[IMAGE:/i.test(trimmed);
      const isImageTag = /^<img\b/i.test(trimmed);
      if (isImageToken || isImageTag) {
        const tokenBody = isImageToken
          ? trimmed.replace(/^\[IMAGE:\s*/i, "").replace(/\]$/, "")
          : "";
        const [rawImageUrl, rawCaption] = tokenBody.split("|");
        const imageUrl = isImageToken
          ? rawImageUrl?.trim()
          : trimmed.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
        const caption = isImageToken
          ? rawCaption?.trim() || ""
          : trimmed.match(/\balt\s*=\s*["']([^"']*)["']/i)?.[1] || "";
        const onlineImageUrl = this.toOnlineImageUrl(imageUrl);

        return onlineImageUrl
          ? { key, isImage: true, imageUrl: onlineImageUrl, caption }
          : {
              key,
              isText: true,
              html: "<p>Image unavailable. Use a public HTTPS image URL.</p>"
            };
      }

      const hasHtmlTags =
        /<\/?(p|h[1-6]|ul|ol|li|table|div|strong|b|br)\b/i.test(trimmed);
      const html = hasHtmlTags
        ? trimmed
        : trimmed
            .split(/\r?\n/)
            .map((line) => {
              const text = line.trim();
              if (!text) {
                return "";
              }
              const escaped = text
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;");
              if (/^\d+\.\s+/.test(text)) {
                return `<h3>${escaped}</h3>`;
              }
              if (text.startsWith("- ") || text.startsWith("• ")) {
                return `<ul><li>${escaped.substring(2)}</li></ul>`;
              }
              return `<p>${escaped}</p>`;
            })
            .join("");

      return { key, isText: true, html };
    });
  }

  // Build module sidebar state and current-question display data.
  get currentModuleIndex() {
    return this.modules.findIndex((module) => module.id === this.moduleId);
  }

  get disablePrevModule() {
    return this.currentModuleIndex <= 0;
  }

  get disableNextModule() {
    return (
      this.currentModuleIndex < 0 ||
      this.currentModuleIndex >= this.modules.length - 1
    );
  }

  get sidebarModules() {
    return this.modules.map((module) => {
      const progress = this.moduleProgressList.find(
        (item) => item.moduleId === module.id
      );
      const isDone = progress?.status === "Completed";
      const isCurrent = module.id === this.moduleId;
      return {
        ...module,
        isDone,
        statusIconName: isDone ? "utility:success" : null,
        rowClass: isCurrent ? "side-mod-item active" : "side-mod-item"
      };
    });
  }

  get isCurrentModuleCompleted() {
    return (
      this.optimisticallyCompletedModuleIds.includes(this.moduleId) ||
      this.moduleProgressList.some(
        (item) => item.moduleId === this.moduleId && item.status === "Completed"
      )
    );
  }

  get completeButtonClass() {
    return this.isCurrentModuleCompleted ? "complete-btn done" : "complete-btn";
  }

  get hasQuiz() {
    return Boolean(this.quiz && this.questions.length > 0);
  }

  get currentQuestion() {
    const question = this.questions[this.currentQuestionIndex];
    if (!question) {
      return null;
    }
    const selectedAnswer = this.selectedAnswers[question.id];
    return {
      ...question,
      numberLabel: `Question ${this.currentQuestionIndex + 1} of ${this.questions.length}`,
      options: question.options.map((option) => ({
        ...option,
        cardClass:
          selectedAnswer === option.key ? "option-btn selected" : "option-btn"
      }))
    };
  }

  get isFirstQuestion() {
    return this.currentQuestionIndex === 0;
  }

  get isLastQuestion() {
    return this.currentQuestionIndex === this.questions.length - 1;
  }

  get latestAttempt() {
    return this.quizAttempts.length > 0 ? this.quizAttempts[0] : null;
  }

  get latestAttemptQuestionCount() {
    return (
      (this.latestAttempt?.correct || 0) + (this.latestAttempt?.incorrect || 0)
    );
  }

  // Return to the course overview while retaining the course ID in page state.
  handleBackToCourse() {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "Course_Details__c" },
      state: { c__courseId: this.courseId }
    });
  }

  // Switch modules from the sidebar or move to the previous/next lesson.
  handleSwitchModule(event) {
    const moduleId = event.currentTarget.dataset.id;
    this.navigateToModule(moduleId);
  }

  handlePrevModule() {
    if (!this.disablePrevModule) {
      this.navigateToModule(this.modules[this.currentModuleIndex - 1].id);
    }
  }

  handleNextModule() {
    if (!this.disableNextModule) {
      this.navigateToModule(this.modules[this.currentModuleIndex + 1].id);
    }
  }

  navigateToModule(moduleId) {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "Module_Content__c" },
      state: {
        c__moduleId: moduleId,
        c__courseId: this.courseId
      }
    });
  }

  // Reuse an existing enrollment or create one before saving progress.
  async ensureEnrollment() {
    if (this.enrollment?.id) {
      return this.enrollment.id;
    }

    const existingEnrollment = this.enrollments.find(
      (item) => item.courseId === this.courseId
    );
    if (existingEnrollment) {
      this.enrollment = existingEnrollment;
      return existingEnrollment.id;
    }

    if (!this.learnerProfileId || !this.courseId) {
      throw new Error("Learner profile or course information is missing.");
    }

    const today = new Date().toISOString().split("T")[0];
    const newEnrollment = await createRecord({
      apiName: "LMS_Enrollment__c",
      fields: {
        Course__c: this.courseId,
        Learner_Profile__c: this.learnerProfileId,
        Enrollment_Date__c: today,
        Enrollment_Status__c: "In Progress",
        Completion_Percentage__c: 0
      }
    });

    this.enrollment = {
      id: newEnrollment.id,
      courseId: this.courseId,
      status: "In Progress",
      completion: 0,
      points: 0
    };
    this.enrollments = deduplicateEnrollments([
      ...this.enrollments,
      this.enrollment
    ]);
    await Promise.all([
      notifyRecordUpdateAvailable([{ recordId: newEnrollment.id }]),
      refreshGraphQL(this.wiredEnrollmentResult)
    ]);
    return newEnrollment.id;
  }

  // Save module completion and recalculate the enrollment's course progress.
  async handleMarkComplete() {
    this.clearAlerts();
    if (!this.learnerProfileId || !this.moduleId) {
      this.showError(
        null,
        "Learner profile or module information is missing. Please refresh the page."
      );
      return;
    }

    if (
      this.isBusy ||
      this.isInitialLoading ||
      this.isActionDataLoading ||
      this.isCurrentModuleCompleted
    ) {
      return;
    }

    if (!this.courseId) {
      this.showError(
        null,
        "Course information is missing. Please refresh the page."
      );
      return;
    }

    const moduleId = this.moduleId;
    this.optimisticallyCompletedModuleIds = [
      ...new Set([...this.optimisticallyCompletedModuleIds, moduleId])
    ];
    this.isCompletingModule = true;
    this.isBusy = true;
    let progressSaved = false;
    let progressRecordIds = [];
    try {
      const activeEnrollmentId = await this.ensureEnrollment();
      const today = new Date().toISOString().split("T")[0];
      const existing = this.moduleProgressList.filter(
        (progress) => progress.moduleId === moduleId
      );

      if (existing.length > 0) {
        await Promise.all(
          existing.map((progress) =>
            updateRecord({
              fields: {
                Id: progress.id,
                Progress_Status__c: "Completed",
                Completion_Percentage__c: 100,
                Completed_Date__c: today
              }
            })
          )
        );
        progressRecordIds = existing.map((progress) => progress.id);
        this.moduleProgressList = this.moduleProgressList.map((progress) => {
          return progress.moduleId === moduleId
            ? { ...progress, status: "Completed" }
            : progress;
        });
      } else {
        const newProgress = await createRecord({
          apiName: "LMS_Module_Progress__c",
          fields: {
            Enrollment__c: activeEnrollmentId,
            Module__c: moduleId,
            Progress_Status__c: "Completed",
            Completion_Percentage__c: 100,
            Started_Date__c: today,
            Completed_Date__c: today
          }
        });
        progressRecordIds = [newProgress.id];
        this.moduleProgressList = [
          ...this.moduleProgressList,
          { id: newProgress.id, moduleId, status: "Completed" }
        ];
      }

      progressSaved = true;
      const completedModuleIds = new Set(
        this.moduleProgressList
          .filter((progress) => progress.status === "Completed")
          .map((progress) => progress.moduleId)
      );
      completedModuleIds.add(moduleId);

      const completedCount = this.modules.filter((module) =>
        completedModuleIds.has(module.id)
      ).length;
      const newCompletion = Math.min(
        100,
        Math.round((completedCount / Math.max(this.modules.length, 1)) * 100)
      );
      const enrollmentStatus =
        newCompletion === 100 ? "Completed" : "In Progress";
      await updateRecord({
        fields: {
          Id: activeEnrollmentId,
          Completion_Percentage__c: newCompletion,
          Enrollment_Status__c: enrollmentStatus
        }
      });
      this.enrollment = {
        ...this.enrollment,
        id: activeEnrollmentId,
        completion: newCompletion,
        status: enrollmentStatus
      };
      this.enrollments = deduplicateEnrollments(
        this.enrollments.map((enrollment) => {
          return enrollment.id === activeEnrollmentId
            ? this.enrollment
            : enrollment;
        })
      );
      await Promise.all([
        notifyRecordUpdateAvailable(
          [...progressRecordIds, activeEnrollmentId].map((recordId) => ({
            recordId
          }))
        ),
        refreshGraphQL(this.wiredProgressResult),
        refreshGraphQL(this.wiredEnrollmentResult)
      ]);
      this.showSuccess(
        `Module marked complete. Course progress is now ${newCompletion}%.`
      );
    } catch (error) {
      if (!progressSaved) {
        this.optimisticallyCompletedModuleIds =
          this.optimisticallyCompletedModuleIds.filter((id) => id !== moduleId);
        this.showError(error, "Unable to mark the module complete.");
      } else {
        this.showError(
          error,
          "The module is complete, but course progress could not be updated."
        );
      }
    } finally {
      this.isCompletingModule = false;
      this.isBusy = false;
    }
  }

  // Keep quiz answers in local state while the learner navigates questions.
  handleSelectOption(event) {
    if (
      !this.currentQuestion ||
      this.isQuizReviewVisible ||
      this.hasQuizAttempt ||
      this.isBusy
    ) {
      return;
    }
    const questionId = this.currentQuestion.id;
    const choice = event.currentTarget.dataset.key;
    this.selectedAnswers = {
      ...this.selectedAnswers,
      [questionId]: choice
    };
  }

  handlePrevQuestion() {
    if (!this.isBusy && !this.isFirstQuestion) {
      this.currentQuestionIndex -= 1;
    }
  }

  handleNextQuestion() {
    if (!this.isBusy && !this.isLastQuestion) {
      this.currentQuestionIndex += 1;
    }
  }

  // Create the attempt and responses, then submit the attempt to the grading Flow.
  async handleSubmitQuiz() {
    if (!this.quiz || !this.questions.length) {
      this.showError(null, "Quiz information is missing.");
      return;
    }
    if (
      this.isBusy ||
      this.isQuizGrading ||
      this.isInitialLoading ||
      this.isActionDataLoading ||
      !this.hasResolvedAttempts ||
      this.quizAttemptsLoadFailed
    ) {
      return;
    }
    if (this.hasQuizAttempt) {
      this.showError(null, "This quiz has already been submitted.");
      return;
    }

    const unanswered = this.questions.some(
      (question) => !this.selectedAnswers[question.id]
    );
    if (unanswered) {
      this.showError(null, "Please answer every question before submitting.");
      return;
    }

    this.clearAlerts();
    this.isSubmittingQuiz = true;
    this.isBusy = true;
    try {
      const enrollmentId = await this.ensureEnrollment();
      const now = new Date().toISOString();
      const nextSequence =
        Math.max(0, ...this.quizAttempts.map((attempt) => attempt.sequence)) +
        1;
      const attemptRecord = await createRecord({
        apiName: "LMS_Quiz_Attempt__c",
        fields: {
          Enrollment__c: enrollmentId,
          Quiz__c: this.quiz.id,
          Attempt_Date__c: now,
          Attempt_Sequence__c: nextSequence,
          Attempt_Status__c: "Started"
        }
      });
      const newAttempt = {
        id: attemptRecord.id,
        sequence: nextSequence,
        status: "Started",
        correct: 0,
        incorrect: 0,
        score: 0,
        scorePct: 0,
        totalPoints: 0,
        isPassed: false
      };
      this.quizAttempts = [
        newAttempt,
        ...this.quizAttempts.filter(
          (attempt) => attempt.id !== attemptRecord.id
        )
      ];
      this.hasResolvedAttempts = true;
      this.hasResolvedResponses = true;
      this.isQuizReviewVisible = false;
      await notifyRecordUpdateAvailable([
        { recordId: attemptRecord.id },
        { recordId: enrollmentId }
      ]);

      const responsePromises = this.questions.map((question) => {
        const answer = this.selectedAnswers[question.id];
        return createRecord({
          apiName: "LMS_Quiz_Response__c",
          fields: {
            Quiz_Attempt__c: attemptRecord.id,
            Quiz_Question__c: question.id,
            Selected_Answer__c: answer
          }
        });
      });
      const responseRecords = await Promise.all(responsePromises);
      await updateRecord({
        fields: {
          Id: attemptRecord.id,
          Attempt_Status__c: "Submitted"
        }
      });
      this.quizAttempts = this.quizAttempts.map((attempt) => {
        return attempt.id === attemptRecord.id
          ? { ...attempt, status: "Submitted" }
          : attempt;
      });
      await Promise.all([
        notifyRecordUpdateAvailable([
          { recordId: attemptRecord.id },
          { recordId: enrollmentId },
          ...responseRecords.map((response) => ({ recordId: response.id })),
          ...this.moduleProgressList.map((progress) => ({
            recordId: progress.id
          }))
        ]),
        refreshGraphQL(this.wiredAttemptsResult),
        refreshGraphQL(this.wiredResponsesResult),
        refreshGraphQL(this.wiredProgressResult),
        refreshGraphQL(this.wiredEnrollmentResult)
      ]);
      this.selectedAnswers = {};
      this.currentQuestionIndex = 0;
      this.isQuizReviewVisible = this.latestAttempt?.status === "Evaluated";
      if (this.isQuizReviewVisible) {
        this.showSuccess(
          "Quiz graded successfully. Review your results below."
        );
      } else {
        this.showSuccess(
          "Quiz submitted. Your one-time submission is locked while grading finishes."
        );
      }
    } catch (error) {
      this.showError(error, "Unable to submit the quiz.");
    } finally {
      this.isSubmittingQuiz = false;
      this.isBusy = false;
    }
  }

  // Capture private note text and persist it through Lightning Data Service.
  handleNoteTitle(event) {
    this.noteTitle = event.target.value;
  }

  handleNoteContent(event) {
    this.noteContent = event.target.value;
  }

  async handleAddNote() {
    if (!this.noteTitle.trim() || !this.noteContent.trim()) {
      this.showError(null, "Enter both a title and note before saving.");
      return;
    }
    if (!this.learnerProfileId || !this.moduleId) {
      this.showError(null, "Learner profile or module information is missing.");
      return;
    }

    this.clearAlerts();
    this.isSavingNote = true;
    this.isBusy = true;
    try {
      const note = await createRecord({
        apiName: "LMS_Learner_Note__c",
        fields: {
          Name: this.noteTitle.trim(),
          Note_Content__c: this.noteContent.trim(),
          Learner_Profile__c: this.learnerProfileId,
          Module__c: this.moduleId
        }
      });
      this.notes = [
        ...this.notes,
        {
          id: note.id,
          title: this.noteTitle.trim(),
          content: this.noteContent.trim()
        }
      ];
      await Promise.all([
        notifyRecordUpdateAvailable([{ recordId: note.id }]),
        refreshGraphQL(this.wiredNotesResult)
      ]);
      this.noteTitle = "";
      this.noteContent = "";
      this.showSuccess("Note saved to your learner profile.");
    } catch (error) {
      this.showError(error, "Unable to save your note.");
    } finally {
      this.isSavingNote = false;
      this.isBusy = false;
    }
  }

  // Delete a private note and refresh the module's note list.
  async handleRemoveNote(event) {
    const noteId = event.currentTarget.dataset.id;
    if (!noteId) {
      this.showError(null, "The note could not be identified.");
      return;
    }

    this.clearAlerts();
    this.isDeletingNote = true;
    this.isBusy = true;
    try {
      await deleteRecord(noteId);
      this.notes = this.notes.filter((note) => note.id !== noteId);
      await refreshGraphQL(this.wiredNotesResult);
      this.showSuccess("Note deleted.");
    } catch (error) {
      this.showError(error, "Unable to delete your note.");
    } finally {
      this.isDeletingNote = false;
      this.isBusy = false;
    }
  }
}
