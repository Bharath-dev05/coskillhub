import { LightningElement, wire } from "lwc";
import { gql, graphql } from "lightning/graphql";
import { CurrentPageReference, NavigationMixin } from "lightning/navigation";
import {
  createRecord,
  updateRecord,
  deleteRecord
} from "lightning/uiRecordApi";
import { refreshApex } from "@salesforce/apex";
import USER_ID from "@salesforce/user/Id";
import { deduplicateEnrollments } from "c/coSkillHubEnrollmentUtils";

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
  isBusy = false;
  errorMessage = "";
  hasLoadedProfile = false;
  hasLoadedAllCourses = false;
  hasLoadedEnrollments = false;
  hasLoadedCourse = false;
  hasLoadedCurrentEnrollment = false;
  hasLoadedModules = false;
  hasLoadedProgress = false;

  wiredNotesResult;

  @wire(CurrentPageReference)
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
  wiredProfile({ data, errors }) {
    if (data) {
      const edges = data.uiapi.query.LMS_Learner_Profile__c.edges;
      const profileId = edges.length > 0 ? edges[0].node.Id : null;
      if (profileId !== this.learnerProfileId) {
        this.hasLoadedEnrollments = false;
        this.hasLoadedCurrentEnrollment = false;
        this.hasLoadedProgress = false;
      }
      this.learnerProfileId = profileId;
      this.hasLoadedProfile = true;
    } else if (errors) {
      this.errorMessage = "Unable to load your learner profile.";
      this.hasLoadedProfile = true;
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
  wiredAllCourses({ data, errors }) {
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
      this.hasLoadedAllCourses = true;
      this.resolveDefaultCourse();
    } else if (errors) {
      this.errorMessage = "Unable to load courses.";
      this.hasLoadedAllCourses = true;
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
  wiredEnrollments({ data, errors }) {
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
      this.hasLoadedEnrollments = true;
      this.resolveDefaultCourse();
    } else if (errors) {
      this.errorMessage = "Unable to load your enrolled courses.";
      this.hasLoadedEnrollments = true;
    }
  }

  get enrollmentsVars() {
    return { profileId: this.learnerProfileId };
  }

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
  wiredCourse({ data, errors }) {
    if (data) {
      const edges = data.uiapi.query.LMS_Course__c.edges;
      if (edges.length > 0) {
        const node = edges[0].node;
        this.course = {
          id: node.Id,
          name: node.Name.value,
          category:
            node.Course_Category__c?.displayValue ||
            node.Course_Category__c?.value ||
            "Course",
          description: node.Course_Description__c?.value || "",
          imageUrl: node.Course_Image_URL__c?.value || null,
          objectives:
            node.Learning_Objectives__c?.value || "No objectives listed.",
          totalModules: node.Total_Modules__c?.value ?? 0
        };
      } else {
        this.errorMessage = "The requested course could not be found.";
      }
      this.hasLoadedCourse = true;
    } else if (errors) {
      this.errorMessage = "Unable to load course details.";
      this.hasLoadedCourse = true;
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
  wiredEnrollment({ data, errors }) {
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
      this.hasLoadedCurrentEnrollment = true;
    } else if (errors) {
      this.errorMessage = "Unable to load your course enrollment.";
      this.hasLoadedCurrentEnrollment = true;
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
  wiredModules({ data, errors }) {
    if (data) {
      this.modules = data.uiapi.query.LMS_Module__c.edges.map((edge) => ({
        id: edge.node.Id,
        name: edge.node.Name.value,
        order: edge.node.Module_Order__c?.value ?? 0,
        description: edge.node.Module_Description__c?.value || "",
        duration: edge.node.Estimated_Duration__c?.value ?? 0
      }));
      this.hasLoadedModules = true;
      if (this.modules.length > 0 && !this.selectedModuleIdForNote) {
        this.selectedModuleIdForNote = this.modules[0].id;
      }
    } else if (errors) {
      this.errorMessage = "Unable to load course modules.";
      this.hasLoadedModules = true;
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
  wiredProgress({ data, errors }) {
    if (data) {
      this.moduleProgress = data.uiapi.query.LMS_Module_Progress__c.edges.map(
        (edge) => ({
          id: edge.node.Id,
          moduleId: edge.node.Module__c?.value,
          status: edge.node.Progress_Status__c?.value || "Not Started"
        })
      );
      this.hasLoadedProgress = true;
    } else if (errors) {
      this.errorMessage = "Unable to load module progress.";
      this.hasLoadedProgress = true;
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
  wiredNotes(result) {
    this.wiredNotesResult = result;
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
    } else if (result.errors) {
      this.errorMessage = "Unable to load your notes.";
    }
  }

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

  get enrollmentStatus() {
    return this.enrollment ? this.enrollment.status : "Not Enrolled";
  }

  get totalEstimatedMinutes() {
    return this.modules.reduce(
      (total, module) => total + (module.duration || 0),
      0
    );
  }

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

  get courseNotes() {
    const moduleIds = new Set(this.modules.map((module) => module.id));
    return this.notes
      .filter((note) => moduleIds.has(note.moduleId))
      .map((note) => {
        const module = this.modules.find((item) => item.id === note.moduleId);
        return {
          ...note,
          moduleName: module ? module.name : "Module Note"
        };
      });
  }

  get noteSaveLabel() {
    return this.editingNoteId ? "Update Note" : "Save Note";
  }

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

  handleNoteModuleChange(event) {
    this.selectedModuleIdForNote = event.detail.value;
  }

  handleNoteTitleChange(event) {
    this.noteTitle = event.target.value;
  }

  handleNoteContentChange(event) {
    this.noteContent = event.target.value;
  }

  handleEditNote(event) {
    const noteId = event.currentTarget.dataset.id;
    const note = this.notes.find((item) => item.id === noteId);
    if (note) {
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

  async handleSaveNote() {
    if (
      !this.noteTitle ||
      !this.noteContent ||
      !this.selectedModuleIdForNote ||
      !this.learnerProfileId
    ) {
      this.errorMessage =
        "Please select a module and enter both a title and note content.";
      return;
    }

    this.errorMessage = "";
    this.isBusy = true;
    try {
      if (this.editingNoteId) {
        await updateRecord({
          fields: {
            Id: this.editingNoteId,
            Name: this.noteTitle,
            Note_Content__c: this.noteContent,
            Module__c: this.selectedModuleIdForNote
          }
        });
      } else {
        await createRecord({
          apiName: "LMS_Learner_Note__c",
          fields: {
            Name: this.noteTitle,
            Note_Content__c: this.noteContent,
            Learner_Profile__c: this.learnerProfileId,
            Module__c: this.selectedModuleIdForNote
          }
        });
      }
      this.handleCancelEdit();
      await refreshApex(this.wiredNotesResult);
    } catch (error) {
      this.errorMessage =
        error?.body?.message || error?.message || "Unable to save note.";
    } finally {
      this.isBusy = false;
    }
  }

  async handleDeleteNote(event) {
    const noteId = event.currentTarget.dataset.id;
    this.errorMessage = "";
    this.isBusy = true;
    try {
      await deleteRecord(noteId);
      await refreshApex(this.wiredNotesResult);
    } catch (error) {
      this.errorMessage =
        error?.body?.message || error?.message || "Unable to delete note.";
    } finally {
      this.isBusy = false;
    }
  }
}
