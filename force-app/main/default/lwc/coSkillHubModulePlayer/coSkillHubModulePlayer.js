import { LightningElement, wire } from "lwc";
import { gql, graphql } from "lightning/graphql";
import { CurrentPageReference, NavigationMixin } from "lightning/navigation";
import {
  createRecord,
  deleteRecord,
  updateRecord
} from "lightning/uiRecordApi";
import { refreshApex } from "@salesforce/apex";
import USER_ID from "@salesforce/user/Id";
import { deduplicateEnrollments } from "c/coSkillHubEnrollmentUtils";

const DEFAULT_YOUTUBE_EMBED_URL =
  "https://www.youtube.com/embed/KhFNNYiYiuE?si=n_Z6hGVh01EpYSQn";

export default class CoSkillHubModulePlayer extends NavigationMixin(
  LightningElement
) {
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

  selectedAnswers = {};
  currentQuestionIndex = 0;
  noteTitle = "";
  noteContent = "";
  isBusy = false;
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

  wiredProgressResult;
  wiredNotesResult;
  wiredAttemptsResult;
  wiredEnrollmentResult;

  @wire(CurrentPageReference)
  handlePageRef(pageRef) {
    const state = pageRef?.state;
    if (!state) {
      return;
    }

    const moduleId = state.c__moduleId || state.moduleId || null;
    const courseId = state.c__courseId || state.courseId || null;
    if (moduleId !== this.moduleId || courseId !== this.courseId) {
      this.moduleId = moduleId;
      this.courseId = courseId;
      this.enrollment = null;
      this.enrollments = [];
      this.moduleProgressList = [];
      this.notes = [];
      this.quiz = null;
      this.questions = [];
      this.quizAttempts = [];
      this.quizResponses = [];
      this.currentQuestionIndex = 0;
      this.selectedAnswers = {};
      this.hasResolvedModuleLookup = Boolean(courseId);
      this.hasLoadedModules = false;
      this.hasResolvedEnrollment = false;
      this.hasResolvedProgress = false;
      this.hasResolvedQuiz = false;
      this.hasResolvedQuestions = false;
      this.hasResolvedAttempts = false;
      this.hasResolvedResponses = false;
      this.clearAlerts();
    }
  }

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
  wiredProfile({ data, errors }) {
    if (data) {
      const edges = data.uiapi.query.LMS_Learner_Profile__c.edges;
      this.learnerProfileId = edges.length > 0 ? edges[0].node.Id : null;
      this.hasResolvedProfile = true;
    } else if (errors) {
      this.showError(errors[0], "Unable to load your learner profile.");
      this.hasResolvedProfile = true;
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
  wiredSingleModule({ data, errors }) {
    if (data) {
      const edge = data.uiapi.query.LMS_Module__c.edges[0];
      if (!this.courseId) {
        this.courseId = edge?.node.Course__c?.value || null;
      }
      this.hasResolvedModuleLookup = true;
    } else if (errors) {
      this.showError(errors[0], "Unable to determine the module's course.");
      this.hasResolvedModuleLookup = true;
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
  wiredModules({ data, errors }) {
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
      this.hasLoadedModules = Boolean(this.courseId);
    } else if (errors) {
      this.showError(errors[0], "Unable to load course modules.");
      this.hasLoadedModules = Boolean(this.courseId);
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
  wiredEnrollment(result) {
    this.wiredEnrollmentResult = result;
    const { data, errors } = result;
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
      this.hasResolvedEnrollment = Boolean(this.learnerProfileId);
    } else if (errors) {
      this.showError(errors[0], "Unable to load your course enrollment.");
      this.hasResolvedEnrollment = Boolean(this.learnerProfileId);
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
  wiredProgress(result) {
    this.wiredProgressResult = result;
    if (result.data) {
      this.moduleProgressList =
        result.data.uiapi.query.LMS_Module_Progress__c.edges.map((edge) => ({
          id: edge.node.Id,
          moduleId: edge.node.Module__c?.value,
          status: edge.node.Progress_Status__c?.value || "Not Started"
        }));
      this.hasResolvedProgress = Boolean(this.learnerProfileId);
    } else if (result.errors) {
      this.showError(result.errors[0], "Unable to load module progress.");
      this.hasResolvedProgress = Boolean(this.learnerProfileId);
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
  wiredNotes(result) {
    this.wiredNotesResult = result;
    if (result.data) {
      this.notes = result.data.uiapi.query.LMS_Learner_Note__c.edges.map(
        (edge) => ({
          id: edge.node.Id,
          title: edge.node.Name.value,
          content: edge.node.Note_Content__c?.value || ""
        })
      );
    } else if (result.errors) {
      this.showError(result.errors[0], "Unable to load your notes.");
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
  wiredQuiz({ data, errors }) {
    if (data) {
      const edges = data.uiapi.query.LMS_Quiz__c.edges;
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
      this.hasResolvedQuiz = true;
    } else if (errors) {
      this.showError(errors[0], "Unable to load the module quiz.");
      this.hasResolvedQuiz = true;
      this.hasResolvedQuestions = true;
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
  wiredQuestions({ data, errors }) {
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
      this.hasResolvedQuestions = true;
    } else if (errors) {
      this.showError(errors[0], "Unable to load quiz questions.");
      this.hasResolvedQuestions = true;
    }
  }

  get quizVars() {
    return { quizId: this.quiz?.id || null };
  }

  @wire(graphql, {
    query: gql`
      query GetQuizAttempts($enrollmentId: ID, $quizId: ID) {
        uiapi {
          query {
            LMS_Quiz_Attempt__c(
              where: {
                Enrollment__c: { eq: $enrollmentId }
                Quiz__c: { eq: $quizId }
              }
              orderBy: { Attempt_Sequence__c: { order: DESC } }
              first: 10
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
  wiredAttempts(result) {
    this.wiredAttemptsResult = result;
    if (result.data) {
      this.quizAttempts = result.data.uiapi.query.LMS_Quiz_Attempt__c.edges.map(
        (edge) => ({
          id: edge.node.Id,
          sequence: edge.node.Attempt_Sequence__c?.value ?? 1,
          status: edge.node.Attempt_Status__c?.value || "",
          correct: edge.node.Correct_Answers__c?.value ?? 0,
          incorrect: edge.node.Incorrect_Answers__c?.value ?? 0,
          score: edge.node.Score__c?.value ?? 0,
          scorePct: edge.node.Score_Percentage__c?.value ?? 0,
          totalPoints: edge.node.Total_Possible_Points__c?.value ?? 0,
          isPassed: edge.node.Is_Passed__c?.value || false
        })
      );
      this.isQuizReviewVisible = this.quizAttempts[0]?.status === "Evaluated";
      this.hasResolvedAttempts = true;
      this.hasResolvedResponses = false;
    } else if (result.errors) {
      this.showError(result.errors[0], "Unable to load your quiz attempts.");
      this.hasResolvedAttempts = true;
    }
  }

  get attemptVars() {
    return {
      enrollmentId: this.enrollment?.id || null,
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
                  Selected_Answer_Text__c {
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
  wiredResponses({ data, errors }) {
    if (data) {
      this.quizResponses = data.uiapi.query.LMS_Quiz_Response__c.edges.map(
        (edge) => ({
          id: edge.node.Id,
          questionId: edge.node.Quiz_Question__c?.value,
          selectedAnswerText: edge.node.Selected_Answer_Text__c?.value || "",
          isCorrect: edge.node.Is_Correct__c?.value || false,
          pointsAwarded: edge.node.Points_Awarded__c?.value ?? 0
        })
      );
      this.hasResolvedResponses = true;
    } else if (errors) {
      this.showError(errors[0], "Unable to load your graded quiz responses.");
      this.hasResolvedResponses = true;
    }
  }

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

    return (
      !this.hasResolvedProfile ||
      (!this.courseId && !this.hasResolvedModuleLookup) ||
      (Boolean(this.courseId) &&
        (!this.hasLoadedModules ||
          (Boolean(this.learnerProfileId) &&
            (!this.hasResolvedEnrollment || !this.hasResolvedProgress))))
    );
  }

  get isQuizLoading() {
    return Boolean(
      this.moduleId &&
      this.currentModule &&
      (!this.hasResolvedQuiz || (this.quiz && !this.hasResolvedQuestions))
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
    return this.latestAttempt?.status === "Submitted";
  }

  get isQuizSubmissionDisabled() {
    return this.isBusy || this.isQuizGrading || this.isInitialLoading;
  }

  get disableCompleteButton() {
    return this.isBusy || this.isInitialLoading;
  }

  get showQuizQuestions() {
    return !(
      this.isQuizReviewVisible && this.latestAttempt?.status === "Evaluated"
    );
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

        return {
          ...response,
          questionOrder: question?.order ?? 0,
          questionText: question?.text || "Quiz question",
          answerText:
            response.selectedAnswerText ||
            selectedOption?.label ||
            response.selectedAnswer,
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
    return this.moduleProgressList.some(
      (item) => item.moduleId === this.moduleId && item.status === "Completed"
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

  handleBackToCourse() {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "Course_Details__c" },
      state: { c__courseId: this.courseId }
    });
  }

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

  async ensureEnrollment() {
    if (this.enrollment?.id) {
      return this.enrollment.id;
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
        Completion_Percentage__c: 0,
        Total_Points__c: 0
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
    await refreshApex(this.wiredEnrollmentResult);
    return newEnrollment.id;
  }

  async handleMarkComplete() {
    this.clearAlerts();
    if (!this.learnerProfileId || !this.moduleId) {
      this.showError(
        null,
        "Learner profile or module information is missing. Please refresh the page."
      );
      return;
    }

    if (this.isBusy || this.isInitialLoading) {
      return;
    }

    if (!this.courseId) {
      this.showError(
        null,
        "Course information is missing. Please refresh the page."
      );
      return;
    }

    this.isBusy = true;
    try {
      const activeEnrollmentId = await this.ensureEnrollment();
      const today = new Date().toISOString().split("T")[0];
      const markComplete = !this.isCurrentModuleCompleted;
      const existing = this.moduleProgressList.filter(
        (progress) => progress.moduleId === this.moduleId
      );

      if (existing.length > 0) {
        await Promise.all(
          existing.map((progress) =>
            updateRecord({
              fields: {
                Id: progress.id,
                Progress_Status__c: markComplete ? "Completed" : "In Progress",
                Completion_Percentage__c: markComplete ? 100 : 0,
                Completed_Date__c: markComplete ? today : null
              }
            })
          )
        );
      } else if (markComplete) {
        await createRecord({
          apiName: "LMS_Module_Progress__c",
          fields: {
            Enrollment__c: activeEnrollmentId,
            Module__c: this.moduleId,
            Progress_Status__c: "Completed",
            Completion_Percentage__c: 100,
            Started_Date__c: today,
            Completed_Date__c: today
          }
        });
      }

      const completedModuleIds = new Set(
        this.moduleProgressList
          .filter((progress) => progress.status === "Completed")
          .map((progress) => progress.moduleId)
      );
      if (markComplete) {
        completedModuleIds.add(this.moduleId);
      } else {
        completedModuleIds.delete(this.moduleId);
      }

      await refreshApex(this.wiredProgressResult);
      const completedCount = this.modules.filter((module) =>
        completedModuleIds.has(module.id)
      ).length;
      const newCompletion = Math.min(
        100,
        Math.round((completedCount / Math.max(this.modules.length, 1)) * 100)
      );
      await updateRecord({
        fields: {
          Id: activeEnrollmentId,
          Completion_Percentage__c: newCompletion,
          Enrollment_Status__c:
            newCompletion === 100 ? "Completed" : "In Progress"
        }
      });
      await refreshApex(this.wiredEnrollmentResult);
      this.showSuccess(
        markComplete
          ? `Module marked complete. Course progress is now ${newCompletion}%.`
          : `Module marked incomplete. Course progress is now ${newCompletion}%.`
      );
    } catch (error) {
      this.showError(error, "Unable to mark the module complete.");
    } finally {
      this.isBusy = false;
    }
  }

  handleSelectOption(event) {
    if (!this.currentQuestion || this.isQuizReviewVisible || this.isBusy) {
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

  async handleSubmitQuiz() {
    if (!this.quiz || !this.questions.length) {
      this.showError(null, "Quiz information is missing.");
      return;
    }
    if (this.isBusy || this.isQuizGrading || this.isInitialLoading) {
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

      const responsePromises = this.questions.map((question) => {
        const answer = this.selectedAnswers[question.id];
        const option = question.options.find((item) => item.key === answer);
        return createRecord({
          apiName: "LMS_Quiz_Response__c",
          fields: {
            Quiz_Attempt__c: attemptRecord.id,
            Quiz_Question__c: question.id,
            Selected_Answer__c: answer,
            Selected_Answer_Text__c: option?.label || "",
            Answered_Date__c: now
          }
        });
      });
      await Promise.all(responsePromises);
      await updateRecord({
        fields: {
          Id: attemptRecord.id,
          Attempt_Status__c: "Submitted"
        }
      });
      await refreshApex(this.wiredAttemptsResult);
      await refreshApex(this.wiredEnrollmentResult);
      this.selectedAnswers = {};
      this.currentQuestionIndex = 0;
      this.isQuizReviewVisible = this.latestAttempt?.status === "Evaluated";
      if (this.isQuizReviewVisible) {
        this.showSuccess(
          "Quiz graded successfully. Review your results below."
        );
      } else {
        this.showSuccess(
          "Quiz submitted. Your results are being graded and will appear shortly."
        );
      }
    } catch (error) {
      this.showError(error, "Unable to submit the quiz.");
    } finally {
      this.isBusy = false;
    }
  }

  handleRetakeQuiz() {
    this.selectedAnswers = {};
    this.currentQuestionIndex = 0;
    this.isQuizReviewVisible = false;
    this.clearAlerts();
  }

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
    this.isBusy = true;
    try {
      await createRecord({
        apiName: "LMS_Learner_Note__c",
        fields: {
          Name: this.noteTitle.trim(),
          Note_Content__c: this.noteContent.trim(),
          Learner_Profile__c: this.learnerProfileId,
          Module__c: this.moduleId
        }
      });
      this.noteTitle = "";
      this.noteContent = "";
      await refreshApex(this.wiredNotesResult);
      this.showSuccess("Note saved to your learner profile.");
    } catch (error) {
      this.showError(error, "Unable to save your note.");
    } finally {
      this.isBusy = false;
    }
  }

  async handleRemoveNote(event) {
    const noteId = event.currentTarget.dataset.id;
    if (!noteId) {
      this.showError(null, "The note could not be identified.");
      return;
    }

    this.clearAlerts();
    this.isBusy = true;
    try {
      await deleteRecord(noteId);
      await refreshApex(this.wiredNotesResult);
      this.showSuccess("Note deleted.");
    } catch (error) {
      this.showError(error, "Unable to delete your note.");
    } finally {
      this.isBusy = false;
    }
  }
}
