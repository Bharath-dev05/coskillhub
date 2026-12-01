import { LightningElement, wire } from "lwc";
import { gql, graphql, refreshGraphQL } from "lightning/graphql";
import { CurrentPageReference, NavigationMixin } from "lightning/navigation";
import {
  createRecord,
  updateRecord,
  deleteRecord,
  notifyRecordUpdateAvailable
} from "lightning/uiRecordApi";
import USER_ID from "@salesforce/user/Id";
import { deduplicateEnrollments } from "c/coSkillHubEnrollmentUtils";
import courseArtworkMcn from "@salesforce/resourceUrl/coSkillHubCourseArtworkMcn";
import courseArtworkMce from "@salesforce/resourceUrl/coSkillHubCourseArtworkMce";
import courseArtworkMcp from "@salesforce/resourceUrl/coSkillHubCourseArtworkMcp";
import courseArtworkDefault from "@salesforce/resourceUrl/coSkillHubBannerArtwork";

const COURSE_ARTWORK_BY_CATEGORY = {
  MCN: courseArtworkMcn,
  MCE: courseArtworkMce,
  MCP: courseArtworkMcp
};

export default class CoSkillHubCourseDetail extends NavigationMixin(
  LightningElement
) {
  userId = USER_ID;
  urlCourseId = null;
  selectedCourseId = null;
  learnerProfileId;
  course;
  enrollment;
  allCourses = [];
  enrollments = [];
  modules = [];
  moduleProgress = [];
  notes = [];

  activeTab = "details";
  selectedModuleIdForNote = "";
  noteTitle = "";
  noteContent = "";
  editingNoteId = null;
  deletingNoteId = null;
  isSavingNote = false;
  noteFeedback = "";
  noteFeedbackType = "";
  errorMessage = "";
  hasLoadedProfile = false;
  hasLoadedAllCourses = false;
  hasLoadedEnrollments = false;
  hasLoadedCourse = false;
  hasLoadedCurrentEnrollment = false;
  hasLoadedModules = false;
  hasLoadedProgress = false;
  hasLoadedNotes = false;

  wiredNotesResult;

  // Keep the notes editor height in sync when the template renders.
  renderedCallback() {
    const noteEditor = this.template.querySelector(".note-textarea");
    if (noteEditor) {
      this.resizeNoteEditor(noteEditor);
    }
  }

  // Resize the textarea to fit its current text without an inner scrollbar.
  resizeNoteEditor(editor) {
    editor.style.height = "1px";
    editor.style.height = `${editor.scrollHeight}px`;
    editor.style.overflowY = "hidden";
  }

  @wire(CurrentPageReference)
  // Read the selected course ID from Experience Cloud page state.
  handlePageRef(pageRef) {
    const courseId =
      pageRef?.state?.c__courseId || pageRef?.state?.courseId || null;
    if (courseId !== this.urlCourseId) {
      this.urlCourseId = courseId;
      this.selectedCourseId = courseId;
      this.resetCourseData();
      this.resolveDefaultCourse();
    }
  }

  // Clear course-specific state before switching to another course.
  resetCourseData() {
    this.course = undefined;
    this.enrollment = undefined;
    this.modules = [];
    this.moduleProgress = [];
    this.notes = [];
    this.selectedModuleIdForNote = "";
    this.errorMessage = "";
    this.hasLoadedCourse = false;
    this.hasLoadedCurrentEnrollment = false;
    this.hasLoadedModules = false;
    this.hasLoadedProgress = false;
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
                  Name {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$profileVars"
  })
  // Resolve the learner profile that owns course enrollments and notes.
  wiredProfile({ data, errors }) {
    try {
      if (data) {
        const edges = data.uiapi.query.LMS_Learner_Profile__c.edges;
        const profileId = edges.length > 0 ? edges[0].node.Id : null;
        if (profileId !== this.learnerProfileId) {
          this.hasLoadedEnrollments = false;
          this.hasLoadedCurrentEnrollment = false;
          this.hasLoadedProgress = false;
        }
        this.learnerProfileId = profileId;
      } else if (errors?.length) {
        this.errorMessage = "Unable to load your learner profile.";
      }
    } catch (error) {
      this.errorMessage =
        error?.message || "Unable to load your learner profile.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedProfile = true;
      }
    }
  }

  get profileVars() {
    return { userId: this.userId };
  }

  @wire(graphql, {
    query: gql`
      query GetAllActiveCourses {
        uiapi {
          query {
            LMS_Course__c(
              where: { Is_Active__c: { eq: true } }
              orderBy: { Display_Order__c: { order: ASC } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                  Course_Category__c {
                    value
                    displayValue
                  }
                  Course_Description__c {
                    value
                  }
                  Course_Image_URL__c {
                    value
                  }
                  Learning_Objectives__c {
                    value
                  }
                  Total_Modules__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `
  })
  // Load active course choices for the enrolled-course switcher.
  wiredAllCourses({ data, errors }) {
    try {
      if (data) {
        this.allCourses = data.uiapi.query.LMS_Course__c.edges.map((edge) => ({
          id: edge.node.Id,
          name: edge.node.Name.value,
          category:
            edge.node.Course_Category__c?.displayValue ||
            edge.node.Course_Category__c?.value ||
            "Course",
          description: edge.node.Course_Description__c?.value || "",
          imageUrl: edge.node.Course_Image_URL__c?.value || null,
          objectives:
            edge.node.Learning_Objectives__c?.value || "No objectives listed.",
          totalModules: edge.node.Total_Modules__c?.value ?? 0
        }));
        this.resolveDefaultCourse();
      } else if (errors?.length) {
        this.errorMessage = "Unable to load courses.";
      }
    } catch (error) {
      this.errorMessage = error?.message || "Unable to load courses.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedAllCourses = true;
      }
    }
  }

  @wire(graphql, {
    query: gql`
      query GetLearnerCourseEnrollments($profileId: ID) {
        uiapi {
          query {
            LMS_Enrollment__c(
              where: { Learner_Profile__c: { eq: $profileId } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Course__c {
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
    variables: "$enrollmentsVars"
  })
  // Load and deduplicate the current learner's course enrollments.
  wiredEnrollments({ data, errors }) {
    try {
      if (data) {
        this.enrollments = deduplicateEnrollments(
          data.uiapi.query.LMS_Enrollment__c.edges.map((edge) => ({
            id: edge.node.Id,
            courseId: edge.node.Course__c?.value,
            status: edge.node.Enrollment_Status__c?.value || "In Progress",
            completion: edge.node.Completion_Percentage__c?.value ?? 0,
            points: edge.node.Total_Points__c?.value ?? 0
          }))
        );
        this.resolveDefaultCourse();
      } else if (errors?.length) {
        this.errorMessage = "Unable to load your enrolled courses.";
      }
    } catch (error) {
      this.errorMessage =
        error?.message || "Unable to load your enrolled courses.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedEnrollments = true;
      }
    }
  }

  get enrollmentsVars() {
    return { profileId: this.learnerProfileId };
  }

  // Choose the URL course, or fall back to the learner's first enrollment.
  resolveDefaultCourse() {
    let nextCourseId = this.selectedCourseId;
    if (this.urlCourseId) {
      nextCourseId = this.urlCourseId;
    } else if (!nextCourseId && this.enrollments.length > 0) {
      nextCourseId = this.enrollments[0].courseId;
    }

    if (nextCourseId !== this.selectedCourseId) {
      this.selectedCourseId = nextCourseId;
      this.course = undefined;
      this.enrollment = undefined;
      this.modules = [];
      this.moduleProgress = [];
      this.hasLoadedCourse = false;
      this.hasLoadedCurrentEnrollment = false;
      this.hasLoadedModules = false;
      this.hasLoadedProgress = false;
    }
  }

  // Wait for every data set required to render the selected course page.
  get isInitialLoading() {
    return (
      !this.hasLoadedProfile ||
      !this.hasLoadedAllCourses ||
      (Boolean(this.learnerProfileId) && !this.hasLoadedEnrollments) ||
      (Boolean(this.selectedCourseId) &&
        (!this.hasLoadedCourse ||
          !this.hasLoadedCurrentEnrollment ||
          !this.hasLoadedModules ||
          !this.hasLoadedProgress))
    );
  }

  get enrolledCoursePills() {
    return this.enrollments
      .map((enrollment) => {
        const course = this.allCourses.find(
          (item) => item.id === enrollment.courseId
        );
        if (!course) {
          return null;
        }
        return {
          id: course.id,
          name: course.name,
          completion: enrollment.completion,
          cssClass:
            course.id === this.selectedCourseId ? "enr-pill active" : "enr-pill"
        };
      })
      .filter(Boolean);
  }

  get hasEnrolledCourses() {
    return this.enrolledCoursePills.length > 0;
  }

  @wire(graphql, {
    query: gql`
      query GetCourseDetail($courseId: ID) {
        uiapi {
          query {
            LMS_Course__c(where: { Id: { eq: $courseId } }, first: 1) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                  Course_Category__c {
                    value
                    displayValue
                  }
                  Course_Description__c {
                    value
                  }
                  Course_Image_URL__c {
                    value
                  }
                  Learning_Objectives__c {
                    value
                  }
                  Total_Modules__c {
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
  // Normalize the selected course record and choose its artwork.
  wiredCourse({ data, errors }) {
    try {
      if (data) {
        const edges = data.uiapi.query.LMS_Course__c.edges;
        if (edges.length > 0) {
          const node = edges[0].node;
          const categoryValue = node.Course_Category__c?.value;
          this.course = {
            id: node.Id,
            name: node.Name.value,
            category:
              node.Course_Category__c?.displayValue ||
              categoryValue ||
              "Course",
            description: node.Course_Description__c?.value || "",
            imageUrl:
              node.Course_Image_URL__c?.value ||
              COURSE_ARTWORK_BY_CATEGORY[categoryValue] ||
              courseArtworkDefault,
            objectives:
              node.Learning_Objectives__c?.value || "No objectives listed.",
            totalModules: node.Total_Modules__c?.value ?? 0
          };
          if (
            this.errorMessage === "The requested course could not be found."
          ) {
            this.errorMessage = "";
          }
        } else if (this.selectedCourseId) {
          this.errorMessage = "The requested course could not be found.";
        }
      } else if (errors?.length) {
        this.errorMessage = "Unable to load course details.";
      }
    } catch (error) {
      this.errorMessage = error?.message || "Unable to load course details.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedCourse = true;
      }
    }
  }

  get courseVars() {
    return { courseId: this.selectedCourseId };
  }

  @wire(graphql, {
    query: gql`
      query GetCourseEnrollment($profileId: ID, $courseId: ID) {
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
  // Find this learner's enrollment for the selected course.
  wiredEnrollment({ data, errors }) {
    try {
      if (data) {
        const enrollments = deduplicateEnrollments(
          data.uiapi.query.LMS_Enrollment__c.edges.map((edge) => ({
            id: edge.node.Id,
            courseId: edge.node.Course__c?.value,
            status: edge.node.Enrollment_Status__c?.value || "In Progress",
            completion: edge.node.Completion_Percentage__c?.value ?? 0,
            points: edge.node.Total_Points__c?.value ?? 0
          }))
        );
        const selectedEnrollment =
          enrollments.find(
            (candidate) => candidate.courseId === this.selectedCourseId
          ) || null;
        if (selectedEnrollment?.id !== this.enrollment?.id) {
          this.hasLoadedProgress = false;
        }
        this.enrollment = selectedEnrollment;
      } else if (errors?.length) {
        this.errorMessage = "Unable to load your course enrollment.";
      }
    } catch (error) {
      this.errorMessage =
        error?.message || "Unable to load your course enrollment.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedCurrentEnrollment = true;
      }
    }
  }

  get enrollmentVars() {
    return {
      profileId: this.learnerProfileId,
      courseId: this.selectedCourseId
    };
  }

  @wire(graphql, {
    query: gql`
      query GetModulesForCourse($courseId: ID) {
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
                  Estimated_Duration__c {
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
  // Load the selected course's active modules in display order.
  wiredModules({ data, errors }) {
    try {
      if (data) {
        this.modules = data.uiapi.query.LMS_Module__c.edges.map((edge) => ({
          id: edge.node.Id,
          name: edge.node.Name.value,
          order: edge.node.Module_Order__c?.value ?? 0,
          description: edge.node.Module_Description__c?.value || "",
          duration: edge.node.Estimated_Duration__c?.value ?? 0
        }));
        if (this.modules.length > 0 && !this.selectedModuleIdForNote) {
          this.selectedModuleIdForNote = this.modules[0].id;
        }
      } else if (errors?.length) {
        this.errorMessage = "Unable to load course modules.";
      }
    } catch (error) {
      this.errorMessage = error?.message || "Unable to load course modules.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedModules = true;
      }
    }
  }

  @wire(graphql, {
    query: gql`
      query GetProgressForEnrollment($enrollmentId: ID) {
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
  // Load module completion records for the selected enrollment.
  wiredProgress({ data, errors }) {
    try {
      if (data) {
        this.moduleProgress = data.uiapi.query.LMS_Module_Progress__c.edges.map(
          (edge) => ({
            id: edge.node.Id,
            moduleId: edge.node.Module__c?.value,
            status: edge.node.Progress_Status__c?.value || "Not Started"
          })
        );
      } else if (errors?.length) {
        this.errorMessage = "Unable to load module progress.";
      }
    } catch (error) {
      this.errorMessage = error?.message || "Unable to load module progress.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedProgress = true;
      }
    }
  }

  get progressVars() {
    return {
      enrollmentId: this.enrollment ? this.enrollment.id : null
    };
  }

  @wire(graphql, {
    query: gql`
      query GetLearnerNotes($profileId: ID) {
        uiapi {
          query {
            LMS_Learner_Note__c(
              where: { Learner_Profile__c: { eq: $profileId } }
              first: 100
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
                  Module__c {
                    value
                  }
                  Is_Pinned__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$profileVars"
  })
  // Load the learner's notes, which are filtered to this course for display.
  wiredNotes(result) {
    this.wiredNotesResult = result;
    try {
      if (result.data) {
        this.notes = result.data.uiapi.query.LMS_Learner_Note__c.edges.map(
          (edge) => ({
            id: edge.node.Id,
            title: edge.node.Name.value,
            content: edge.node.Note_Content__c?.value || "",
            moduleId: edge.node.Module__c?.value,
            isPinned: edge.node.Is_Pinned__c?.value || false
          })
        );
      } else if (result.errors?.length) {
        this.errorMessage = "Unable to load your notes.";
      }
    } catch (error) {
      this.errorMessage = error?.message || "Unable to load your notes.";
    } finally {
      if (result.data || result.errors?.length) {
        this.hasLoadedNotes = true;
      }
    }
  }

  // Compute tab state, course metrics, module badges, and note form state.
  get isDetailsTab() {
    return this.activeTab === "details";
  }

  get isModulesTab() {
    return this.activeTab === "modules";
  }

  get isNotesTab() {
    return this.activeTab === "notes";
  }

  get detailsTabClass() {
    return this.isDetailsTab ? "tab-btn active" : "tab-btn";
  }

  get modulesTabClass() {
    return this.isModulesTab ? "tab-btn active" : "tab-btn";
  }

  get notesTabClass() {
    return this.isNotesTab ? "tab-btn active" : "tab-btn";
  }

  get moduleCount() {
    return this.modules.length;
  }

  get courseNoteCount() {
    return this.courseNotes.length;
  }

  get courseCompletion() {
    return this.enrollment ? this.enrollment.completion : 0;
  }

  get completedModuleCount() {
    return this.moduleProgress.filter(
      (progress) => progress.status === "Completed"
    ).length;
  }

  get enrollmentStatus() {
    return this.enrollment ? this.enrollment.status : "Not Enrolled";
  }

  get totalEstimatedMinutes() {
    return this.modules.reduce(
      (total, module) => total + (module.duration || 0),
      0
    );
  }

  // Add progress labels and action states to each module for the template.
  get enrichedModules() {
    return this.modules.map((module) => {
      const progress = this.moduleProgress.find(
        (item) => item.moduleId === module.id
      );
      const status = progress ? progress.status : "Not Started";
      let badgeClass = "mod-badge pending";
      let actionLabel = "Start Module";
      if (status === "Completed") {
        badgeClass = "mod-badge done";
        actionLabel = "Review Module";
      } else if (status === "In Progress") {
        badgeClass = "mod-badge active";
        actionLabel = "Continue Module";
      }
      return { ...module, status, badgeClass, actionLabel };
    });
  }

  get moduleOptions() {
    return this.modules.map((module) => ({
      label: `${module.order}. ${module.name}`,
      value: module.id
    }));
  }

  get hasAvailableNoteModules() {
    return this.moduleOptions.length > 0;
  }

  get isNoteSaveDisabled() {
    return this.isNoteActionInProgress || !this.hasAvailableNoteModules;
  }

  get isNoteActionInProgress() {
    return this.isSavingNote || Boolean(this.deletingNoteId);
  }

  get noteFeedbackClass() {
    return `note-feedback note-feedback-${this.noteFeedbackType}`;
  }

  get noteFeedbackRole() {
    return this.noteFeedbackType === "error" ? "alert" : "status";
  }

  get noteActionLabel() {
    return this.isSavingNote ? "Saving your note..." : "Deleting your note...";
  }

  get hasCourseNotes() {
    return this.courseNotes.length > 0;
  }

  get showNotesEmptyState() {
    return this.hasLoadedNotes && this.hasLoadedModules && !this.hasCourseNotes;
  }

  // Show only notes attached to modules in the selected course.
  get courseNotes() {
    const moduleIds = new Set(this.modules.map((module) => module.id));
    return this.notes
      .filter((note) => moduleIds.has(note.moduleId))
      .map((note) => {
        const module = this.modules.find((item) => item.id === note.moduleId);
        return {
          ...note,
          moduleName: module ? module.name : "Module Note",
          isDeleting: note.id === this.deletingNoteId
        };
      });
  }

  get noteSaveLabel() {
    if (this.isSavingNote) {
      return "Saving note...";
    }
    return this.editingNoteId ? "Update Note" : "Save Note";
  }

  // Page actions: return, switch courses, change tabs, and open a module.
  handleBackHome() {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "Home" }
    });
  }

  handleSwitchEnrolledCourse(event) {
    const courseId = event.currentTarget.dataset.id;
    if (courseId && courseId !== this.selectedCourseId) {
      this.urlCourseId = null;
      this.selectedCourseId = courseId;
      this.activeTab = "details";
      this.resetCourseData();
    }
  }

  handleTabSelect(event) {
    this.activeTab = event.currentTarget.dataset.tab;
  }

  handleOpenModule(event) {
    const moduleId = event.currentTarget.dataset.id;
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "Module_Content__c" },
      state: {
        c__moduleId: moduleId,
        c__courseId: this.selectedCourseId
      }
    });
  }

  // Keep note form values current and resize the editor as text is entered.
  handleNoteModuleChange(event) {
    this.selectedModuleIdForNote = event.detail.value;
  }

  handleNoteTitleChange(event) {
    this.noteTitle = event.target.value;
  }

  handleNoteContentChange(event) {
    const noteEditor = event.currentTarget;
    this.noteContent = noteEditor.value;
    this.resizeNoteEditor(noteEditor);
  }

  // Load an existing note into the form or clear the current edit.
  handleEditNote(event) {
    const noteId = event.currentTarget.dataset.id;
    const note = this.notes.find((item) => item.id === noteId);
    if (note) {
      this.noteFeedback = "";
      this.editingNoteId = note.id;
      this.noteTitle = note.title;
      this.noteContent = note.content;
      this.selectedModuleIdForNote = note.moduleId;
    }
  }

  handleCancelEdit() {
    this.editingNoteId = null;
    this.noteTitle = "";
    this.noteContent = "";
  }

  // Validate and create/update a note, then refresh the saved-note list.
  async handleSaveNote() {
    const noteTitle =
      this.template.querySelector("[data-note-title]")?.value ?? this.noteTitle;
    const noteContent =
      this.template.querySelector(".note-textarea")?.value ?? this.noteContent;
    const moduleId =
      this.template.querySelector("[data-note-module]")?.value ??
      this.selectedModuleIdForNote;

    if (
      !noteTitle.trim() ||
      !noteContent.trim() ||
      !moduleId ||
      !this.learnerProfileId
    ) {
      this.noteFeedbackType = "error";
      this.noteFeedback =
        "Please select a module and enter both a title and note content.";
      return;
    }

    this.noteTitle = noteTitle;
    this.noteContent = noteContent;
    this.selectedModuleIdForNote = moduleId;
    const wasEditing = Boolean(this.editingNoteId);
    this.noteFeedback = "";
    this.isSavingNote = true;
    try {
      let savedNote;
      if (this.editingNoteId) {
        const noteId = this.editingNoteId;
        await updateRecord({
          fields: {
            Id: noteId,
            Name: noteTitle,
            Note_Content__c: noteContent,
            Module__c: moduleId
          }
        });
        savedNote = {
          id: noteId,
          title: noteTitle,
          content: noteContent,
          moduleId
        };
        this.notes = this.notes.map((note) => {
          return note.id === noteId ? { ...note, ...savedNote } : note;
        });
      } else {
        const createdNote = await createRecord({
          apiName: "LMS_Learner_Note__c",
          fields: {
            Name: noteTitle,
            Note_Content__c: noteContent,
            Learner_Profile__c: this.learnerProfileId,
            Module__c: moduleId
          }
        });
        savedNote = {
          id: createdNote.id,
          title: noteTitle,
          content: noteContent,
          moduleId,
          isPinned: false
        };
        this.notes = [...this.notes, savedNote];
      }
      this.handleCancelEdit();
      try {
        await Promise.all([
          notifyRecordUpdateAvailable([{ recordId: savedNote.id }]),
          refreshGraphQL(this.wiredNotesResult)
        ]);
        this.noteFeedbackType = "success";
        this.noteFeedback = wasEditing
          ? "Your note was updated."
          : "Your note was saved.";
      } catch (refreshError) {
        this.noteFeedbackType = "warning";
        this.noteFeedback =
          refreshError?.body?.message ||
          `Your note was ${wasEditing ? "updated" : "saved"}, but the notes list could not refresh.`;
      }
    } catch (error) {
      this.noteFeedbackType = "error";
      this.noteFeedback =
        error?.body?.message || error?.message || "Unable to save note.";
    } finally {
      this.isSavingNote = false;
    }
  }

  // Delete the selected note and refresh the list with user feedback.
  async handleDeleteNote(event) {
    const noteId = event.currentTarget.dataset.id;
    this.noteFeedback = "";
    this.deletingNoteId = noteId;
    try {
      await deleteRecord(noteId);
      this.notes = this.notes.filter((note) => note.id !== noteId);
      try {
        await Promise.all([
          notifyRecordUpdateAvailable([{ recordId: noteId }]),
          refreshGraphQL(this.wiredNotesResult)
        ]);
        this.noteFeedbackType = "success";
        this.noteFeedback = "Your note was deleted.";
      } catch (refreshError) {
        this.noteFeedbackType = "warning";
        this.noteFeedback =
          refreshError?.body?.message ||
          "Your note was deleted, but the notes list could not refresh.";
      }
    } catch (error) {
      this.noteFeedbackType = "error";
      this.noteFeedback =
        error?.body?.message || error?.message || "Unable to delete note.";
    } finally {
      this.deletingNoteId = null;
    }
  }
}
