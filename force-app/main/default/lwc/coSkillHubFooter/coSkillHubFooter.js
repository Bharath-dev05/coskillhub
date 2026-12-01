import { LightningElement } from "lwc";
import { NavigationMixin } from "lightning/navigation";
import CO_SKILL_HUB_BRAND_LOGO from "@salesforce/resourceUrl/coSkillHubBrandLogo";

export default class CoSkillHubFooter extends NavigationMixin(
  LightningElement
) {
  brandLogoUrl = CO_SKILL_HUB_BRAND_LOGO;

  // Footer links navigate to the corresponding Experience Cloud named pages.
  handleGoHome() {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "Home" }
    });
  }

  // Open the learner's enrolled-course dashboard.
  handleGoMyLearning() {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "My_Learning__c" }
    });
  }

  // Open the learner's profile and learning summary.
  handleGoProfile() {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "Learner_Profile__c" }
    });
  }
}
