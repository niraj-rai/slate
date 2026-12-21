/**
 * C4 diagrams as code (the C4-PlantUML macros, which Mermaid's C4 diagrams share): the code panel's C4
 * samples and the C4 templates. Each draws as editable shapes (dsl/c4.ts).
 */
export const C4_SAMPLES = {
  c4Context: `C4Context
  title System context: online bookshop
  %% Level 1 of 4: the system as one box, its people and the systems it depends on
  Person(customer, "Customer", "Browses and buys books")
  Person(staff, "Shop staff", "Manages stock and orders")
  System(shop, "Online bookshop", "Lets customers find, order and track books")
  System_Ext(pay, "Payment provider", "Takes card payments")
  System_Ext(mail, "Email service", "Sends order emails")
  System_Ext(warehouse, "Warehouse system", "Picks and ships orders")

  Rel(customer, shop, "Orders books", "HTTPS")
  Rel(staff, shop, "Manages stock", "HTTPS")
  Rel(shop, pay, "Charges cards", "API")
  Rel(shop, mail, "Sends emails", "SMTP")
  Rel(shop, warehouse, "Sends orders", "API")
`,
  c4Container: `C4Container
  title Containers: online bookshop
  %% Level 2: the apps and data stores inside the system, and how they talk
  Person(customer, "Customer", "Browses and buys books")
  System_Boundary(shop, "Online bookshop") {
    Container(web, "Web app", "single-page app", "Catalogue, basket, checkout")
    Container(mobile, "Mobile app", "iOS and Android", "Same features on phones")
    Container(api, "API", "web service", "Business logic as JSON")
    ContainerDb(db, "Database", "relational DB", "Books, customers, orders")
    ContainerDb(search, "Search index", "search engine", "Full-text book search")
    ContainerQueue(jobs, "Job queue", "message queue", "Work to do later")
    Container(worker, "Order worker", "background job", "Payments, emails, shipping")
  }
  System_Ext(pay, "Payment provider", "Takes card payments")

  Rel(customer, web, "Uses", "HTTPS")
  Rel(customer, mobile, "Uses")
  Rel(web, api, "Calls", "JSON/HTTPS")
  Rel(mobile, api, "Calls", "JSON/HTTPS")
  Rel(api, db, "Reads and writes", "SQL")
  Rel(api, search, "Queries")
  Rel(api, jobs, "Queues jobs")
  Rel(worker, jobs, "Takes jobs")
  Rel(worker, pay, "Charges cards", "API")
`,
  c4Component: `C4Component
  title Components: the bookshop API
  %% Level 3: the parts inside one container, and what each uses
  Container(web, "Web app", "single-page app", "Calls the API")
  Container_Boundary(api, "API") {
    Component(catalog, "Catalogue controller", "REST", "Lists and finds books")
    Component(orders, "Order controller", "REST", "Basket and checkout")
    Component(auth, "Sign-in component", "OAuth", "Checks sessions")
    Component(repo, "Order repository", "ORM", "Saves and loads orders")
    Component(payment, "Payment adapter", "SDK", "Wraps the provider API")
  }
  ContainerDb(db, "Database", "relational DB", "Books, customers, orders")
  System_Ext(pay, "Payment provider", "Takes card payments")

  Rel(web, catalog, "Calls")
  Rel(web, orders, "Calls")
  Rel(web, auth, "Signs in")
  Rel(catalog, repo, "Uses")
  Rel(orders, repo, "Uses")
  Rel(orders, payment, "Uses")
  Rel(repo, db, "Reads and writes", "SQL")
  Rel(payment, pay, "Charges cards", "API")
`,
};
