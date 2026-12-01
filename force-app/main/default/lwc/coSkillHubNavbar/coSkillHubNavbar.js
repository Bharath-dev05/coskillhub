import { LightningElement, wire } from "lwc";
import { NavigationMixin, CurrentPageReference } from "lightning/navigation";
import { getRecord, getFieldValue } from "lightning/uiRecordApi";
import { loadStyle } from "lightning/platformResourceLoader";
import basePath from "@salesforce/community/basePath";
import USER_ID from "@salesforce/user/Id";
import isGuest from "@salesforce/user/isGuest";
import USER_NAME_FIELD from "@salesforce/schema/User.Name";
import CO_SKILL_HUB_ROBOTO from "@salesforce/resourceUrl/coSkillHubRoboto";
import CO_SKILL_HUB_BRAND_LOGO from "@salesforce/resourceUrl/coSkillHubBrandLogo";

export default class CoSkillHubNavbar extends NavigationMixin(
  LightningElement
) {
  // Keep the current user, active route, and shared brand asset for the header.
  userId = USER_ID;
  activePageName = "Home";
  brandLogoUrl = CO_SKILL_HUB_BRAND_LOGO;

  // Load the shared font when the navbar is attached to the page.
  connectedCallback() {
    loadStyle(this, CO_SKILL_HUB_ROBOTO).catch((error) => {
      console.error("Failed to load the CO Skill Hub Roboto theme.", error);
    });
  }

  // The template hides the entire navigation bar from guest visitors.
  get isAuthenticatedUser() {
    return !isGuest;
  }

  // Read the signed-in Salesforce user's display name.
  @wire(getRecord, { recordId: "$userId", fields: [USER_NAME_FIELD] })
  userRecord;

  // Track the Experience Cloud route so the matching link can be highlighted.
  @wire(CurrentPageReference)
  setPageRef(pageRef) {
    if (pageRef?.attributes?.name) {
      this.activePageName = pageRef.attributes.name;
    }
  }

  // Provide a safe display name while the user record is loading.
  get learnerName() {
    return this.userRecord?.data
      ? getFieldValue(this.userRecord.data, USER_NAME_FIELD) || "Learner"
      : "Learner";
  }

  // Show only the first name in the compact profile control.
  get learnerFirstName() {
    return this.learnerName.trim().split(/\s+/)[0] || "Learner";
  }

  // Compute active styles for the four primary navigation destinations.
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

  // Navigate by Experience Cloud page API name.
  navigateToPage(pageApiName) {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: pageApiName }
    });
  }

  // Primary navigation click handlers.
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

  // End the Salesforce session and return to the site.
  handleLogout() {
    const sitePrefix = basePath.replace(/\/s$/i, "");
    window.location.href = `${sitePrefix}/secur/logout.jsp`;
  }
}
