# RouteMind Logistics Dashboard

RouteMind is a logistics operations dashboard prototype for planning daily deliveries and keeping track of orders, routes, vehicles, and exceptions. It is built with React, TypeScript, Vite, and Tailwind CSS v4, and is configured to run in Figma Make.

## Features

RouteMind follows the project presentation's DFDs: six modules (Manage Orders, Manage Drivers & Vehicles, Validate Constraints, Optimize Routes, Track Deliveries, Generate Analytics) over eight data stores (D1–D8), with business, driver and customer views.

- **Overview:** At-a-glance delivery metrics, active routes, recent orders, and alerts.
- **Route Planner:** Validates planning constraints, then runs the Python **GNN + MIDEA** AI pipeline to generate a feasible plan with vehicle assignments, stop sequences, ETAs, estimated cost and unassigned orders.
- **Orders (D2):** Browse, filter, add, edit and cancel orders. Customer instructions appear in the order details.
- **Drivers & Vehicles (D3, D4):** Review and add drivers and vehicles.
- **Live Tracking (D7):** Mark the next stop delivered, record delays (re-runs AI replanning) and see each driver's last shared location.
- **Driver View:** The driver's assigned route, delivery and delay updates, current-location sharing (D6) and route-update notifications.
- **Notifications:** Drivers are told about new and changed routes, customers about scheduled and revised ETAs, and the business about newly unassigned orders and customer requests.
- **Analytics and Optimization History (D8):** Delivery outcomes, delays, estimated cost, and every optimization run with its AI pipeline statistics.
- **Settings (D1):** Business profile and the cost per km / per driver hour used to price plans.
- **Customer status:** An order-specific link that shows status, ETA and updates, and lets the customer correct the address, set a preferred window or add delivery instructions.

## Getting started

### Requirements

- Node.js 22.18 or newer in the 22.x series
- Python 3.9 or newer (standard library only) for the AI pipeline
- pnpm 10.34.3 (the repository pins this with Mise)

### Install and run

```bash
pnpm install
pnpm dev:api
```

In a second terminal from the same directory, start the dashboard:

```bash
pnpm dev
```

The API listens on port 3001. Vite proxies `/api` to it. Orders and fleet records are stored in `.route-mind/orders.sqlite` by default. Set `ROUTEMIND_DB` to use a different database file.

Vite prints the local development URL when the server starts. To create and preview a production build:

```bash
pnpm build
pnpm preview
```

Keep the API running while using the preview. Run `pnpm test` to check API validation, assignments, routing constraints, and persistence across restarts.

## Demo data

`npm run demo:seed` creates `.route-mind/demo.sqlite` with a New Delhi business profile, two drivers, two vehicles (100 kg and 40 kg) and six orders for today, including one too heavy for any van (pass another date after `--`, e.g. `npm run demo:seed -- 2026-12-01`). It refuses to touch a database that already has data. Start the API on it with:

```bash
ROUTEMIND_DB=.route-mind/demo.sqlite ROUTEMIND_DEPOT_COORDINATES=77.2167,28.6315 node --env-file=.env.local server/index.mjs
```

## Create your first route plan

1. Get an [openrouteservice API key](https://account.heigit.org/) and set `ROUTEMIND_ORS_KEY` in the API process environment. Set `ROUTEMIND_DEPOT_COORDINATES` to the depot’s longitude and latitude, separated by a comma. Restart the API after setting both variables.
2. Add a driver in **Drivers & Vehicles**, then add a vehicle and select that driver. Add orders for the same date with full delivery addresses, including street, city, and postal code where available.
3. Open **Route Planner**, select the date, and click **Optimize Routes**. The backend looks up road distances and estimated driving times, then sends the delivery graph to the Python GNN + MIDEA pipeline. Select a vehicle to see its stops, ETAs, and load.

The planner checks vehicle capacity, delivery windows, service times, and whether drivers can return to the depot before their shifts end. The **Unassigned orders** list explains why any orders could not be scheduled.

Openrouteservice receives delivery addresses for geocoding and coordinates for road estimates. Each plan supports up to 20 distinct addresses. The saved estimates support delivery updates. © openrouteservice.org by HeiGIT · Map data © OpenStreetMap contributors.

## Try replanning after a delay

1. Generate a plan, then open **Live Tracking** for the same date.
2. Enter the next stop’s completion time and click **Mark next stop delivered**. The order becomes **Delivered** on the Orders screen.
3. Report a delay. The planner can reorder pending stops and move them between vehicles to fit delivery windows, vehicle capacity and driver shifts.
4. To include a new order, an edit or a cancellation, select the date in Route Planner and click **Replan remaining stops**. Replan both dates if an order moves to a different day.
5. Open Optimization History to compare revised ETAs, vehicle assignments and unassigned orders with the preceding plan.

Completed stops keep their vehicle, order and completion time. The planner starts each vehicle at its last completed stop or at the depot and counts delivered weight against the original route capacity. A delay uses the saved travel estimates and advances the affected vehicle’s available time. Use **Replan remaining stops** to refresh travel estimates for new or changed addresses. Dispatchers coordinate parcel transfers when work moves between vehicles.

## Customer status

Open an order and click **Get tracking link**. The order-specific link shows the scheduled window, latest estimated arrival, and actual completion time once delivered. It omits names, addresses, and fleet details. Use it on the same local server for the evaluation. Deployment for external customers needs a reachable host and operator authentication.

## AI route optimization (GNN + MIDEA)

Route generation follows DFD process 4 in the project presentation. Node.js/Express orchestrates the run and a Python AI/ML service (`server/python/route_pipeline.py`) does the optimization:

1. **Receive orders and constraints (4.1–4.2).** Pending orders for the date, vehicle capacities, driver shifts, time windows and service times.
2. **Get distances (4.3).** openrouteservice geocodes addresses and returns a road distance and travel-time matrix.
3. **Build the delivery graph (4.4).** The depot and delivery locations are nodes and travel connections are edges weighted by travel time. Each node carries time-window, service-time, travel-time, demand and priority features.
4. **GNN + MIDEA pipeline (4.5).** A one-layer graph neural network (`graph_model.py`) aggregates each node's neighbours and scores how likely the delivery is to conflict with others. MIDEA (`midea.py`, the Mixture-based Iterated Density-Estimation Evolutionary Algorithm) starts from the GNN-guided order and evolves a population of candidate insertion orders: each generation selects the best 30%, clusters them, fits a normal distribution to each cluster and samples new candidates from the mixture.
5. **Check constraints (4.6).** Every candidate is decoded by cheapest feasible insertion, so capacity, delivery windows, driver shift end and road connectivity are never broken. Orders that cannot fit stay unassigned and are penalised by priority, which feeds back into the next generation. Node.js rebuilds the chosen plan and re-checks every hard limit; a candidate with a violation is rejected and the next one is checked.
6. **Calculate metrics and store (4.7–4.8).** Distance, duration and assignment counts are saved with the plan, and the run statistics (graph size, generations, evaluations, baseline vs selected fitness) are kept in the optimization history.

Priority is a ranking factor: unassigned High orders cost more than Standard or Low ones. The pipeline uses only the Python standard library (Python 3.9 or newer). It runs with `python3` by default; set `ROUTEMIND_PYTHON` to another interpreter, or to `off` to use the JavaScript GNN-guided greedy fallback. If Python cannot run, the plan is still created with the fallback and the history records why.

Run `npm run evaluate:planner` to compare greedy insertion, GNN-guided greedy and GNN + MIDEA on 40 held-out synthetic scenarios with identical inputs. The GNN is trained on a separate set of synthetic scenarios. To regenerate its weights after changing training, run `python3 server/python/graph_model.py --train > server/python/graph_weights.json`. `node --test server/python/*.test.mjs` checks JavaScript/Python GNN parity, plan feasibility and replanning through the pipeline.

## Review history and analytics

Open **Optimization History** for the same planning date and view the delay run. Its details show which ETAs or outcomes changed compared with the preceding saved plan, along with the saved stops and unassigned reasons.

Open **Analytics** for that date to see completed, pending, and unassigned orders in the latest saved plan. The delay total comes from recorded driver events. Distance and duration come from the travel estimates used to generate that plan.

To format the project with the configured formatter:

```bash
pnpm format
```

## Project structure

```text
.
├── .figma/make/       # Figma Make scripts and project configuration
├── public/             # Static assets
├── src/
│   ├── App.tsx         # Dashboard pages and interactions
│   ├── data.ts         # Order and fleet types
│   ├── index.css       # Tailwind import and application styles
│   └── main.tsx        # React entry point
├── index.html
├── package.json
└── vite.config.ts
```

## Tech stack

- React 19 and React DOM
- TypeScript 5.7
- Vite 8
- Tailwind CSS v4
- oxfmt
