// Starts VerdictSLA on page load and exports App.page so site-actions.js and site.js
// share the exact same live ClaimBook instance as the visitor's HTML forms.

import { SlaPage } from "./sla-page.js";

export class App {
  static page = null;

  static start() {
    App.page = new SlaPage(document);
    App.page.init();
    return App.page;
  }
}

App.start();
