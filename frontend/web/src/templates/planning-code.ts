/*
 * Planning templates written as Mermaid code: a Gantt chart, a product roadmap and a scored user
 * journey. Each is drawn as shapes you can edit (dsl/mermaid-gantt.ts, dsl/mermaid-journey.ts) and
 * keeps its code, so changing a date or a score redraws it.
 */

export const GANTT = `gantt
  title Gantt chart: website relaunch
  dateFormat YYYY-MM-DD
  section Design
    Research      :done, research, 2027-03-01, 2w
    Wireframes    :active, wireframes, after research, 2w
  section Build
    Back end      :backend, after wireframes, 17d
    Front end     :crit, frontend, after wireframes, 3w
  section Launch
    Testing       :testing, after frontend, 1w
    Go live       :milestone, golive, after testing, 0d`;

export const ROADMAP = `gantt
  title Product roadmap 2027
  dateFormat YYYY-MM-DD
  axisFormat %b
  section Growth
    Public beta       :beta, 2027-01-04, 9w
    Mobile app        :mobile, after beta, 12w
    Integrations      :integrations, after mobile, 10w
  section Teams
    SSO login         :sso, 2027-02-01, 8w
    Team workspaces   :workspaces, after sso, 10w
    Usage analytics   :analytics, after workspaces, 8w
  section Enterprise
    Enterprise plan   :crit, enterprise, 2027-08-02, 12w
    Self-hosting      :selfhost, after enterprise, 6w
    General availability :milestone, 2027-12-13, 0d`;

export const JOURNEY = `journey
  title Customer journey: a new subscriber
  section Discover
    Sees an ad: 3: Customer
    Reads reviews: 4: Customer
  section Sign up
    Fills in the form: 2: Customer
    Gets the welcome email: 4: Customer, Support
  section Onboard
    Sets up an account: 3: Customer, Support
    First success: 5: Customer
  section Renew
    Gets the invoice: 2: Customer, Billing
    Renews: 4: Customer`;
