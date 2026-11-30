import { LightningElement } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';

export default class CoSkillHubFooter extends NavigationMixin(LightningElement) {
    handleGoHome() {
        this[NavigationMixin.Navigate]({
            type: 'comm__namedPage',
            attributes: { name: 'Home' }
        });
    }

    handleGoMyLearning() {
        this[NavigationMixin.Navigate]({
            type: 'comm__namedPage',
            attributes: { name: 'My_Learning__c' }
        });
    }

    handleGoProfile() {
        this[NavigationMixin.Navigate]({
            type: 'comm__namedPage',
            attributes: { name: 'Learner_Profile__c' }
        });
    }
}
