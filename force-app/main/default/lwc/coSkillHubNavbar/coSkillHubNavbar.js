import { LightningElement, wire } from "lwc";
import { NavigationMixin, CurrentPageReference } from "lightning/navigation";
import { getRecord, getFieldValue } from "lightning/uiRecordApi";
import { loadStyle } from "lightning/platformResourceLoader";
import basePath from "@salesforce/community/basePath";
import USER_ID from "@salesforce/user/Id";
import isGuest from "@salesforce/user/isGuest";
import USER_NAME_FIELD from "@salesforce/schema/User.Name";
import CO_SKILL_HUB_ROBOTO from "@salesforce/resourceUrl/coSkillHubRoboto";

export default class CoSkillHubNavbar extends NavigationMixin(
  LightningElement
) {
  userId = USER_ID;
  activePageName = "Home";

  connectedCallback() {
    loadStyle(this, CO_SKILL_HUB_ROBOTO).catch((error) => {
      console.error("Failed to load the CO Skill Hub Roboto theme.", error);
    });
  }

  get isAuthenticatedUser() {
    return !isGuest;
  }

  @wire(getRecord, { recordId: "$userId", fields: [USER_NAME_FIELD] })
  userRecord;

  @wire(CurrentPageReference)
  setPageRef(pageRef) {
    if (pageRef?.attributes?.name) {
      this.activePageName = pageRef.attributes.name;
    }
  }

  get learnerName() {
    return getFieldValue(this.userRecord.data, USER_NAME_FIELD) || "Learner";
  }

  get userInitials() {
    return this.learnerName
      .split(" ")
      .map((part) => part[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  }

  get homeClass() {
    return this.activePageName === "Home" ? "nav-item active" : "nav-item";
  }

  get coursesClass() {
    return this.activePageName === "Course_Details__c"
      ? "nav-item active"
      : "nav-item";
  }

  get myLearningClass() {
    return this.activePageName === "My_Learning__c"
      ? "nav-item active"
      : "nav-item";
  }

  get profileClass() {
    return this.activePageName === "Learner_Profile__c"
      ? "nav-item active"
      : "nav-item";
  }

  navigateToPage(pageApiName) {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: pageApiName }
    });
  }

  handleNavHome() {
    this.navigateToPage("Home");
  }

  handleNavCourses() {
    this.navigateToPage("Course_Details__c");
  }

  handleNavMyLearning() {
    this.navigateToPage("My_Learning__c");
  }

  handleNavProfile() {
    this.navigateToPage("Learner_Profile__c");
  }

  handleLogout() {
    const sitePrefix = basePath.replace(/\/s$/i, "");
    window.location.href = `${sitePrefix}/secur/logout.jsp`;
  }
}
