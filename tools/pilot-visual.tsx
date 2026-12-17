// Vite resolves this virtual entry in frontend/. Never imported into the app.
import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route } from "react-router";
import { MotionProvider } from "/src/motion/MotionProvider";
import { FlowPage } from "/src/surfaces/founder-flow/FlowPage";
import {
  ProblemConfirm,
  SolutionConfirm,
} from "/src/surfaces/founder-flow/ConfirmAnswer";
import { InviteClaim } from "/src/surfaces/founder-flow/InviteClaim";
import { ReachScreen } from "/src/surfaces/founder-flow/ReachStep";
import { PositioningStep } from "/src/surfaces/founder-flow/PositioningStep";
import { EmailStep } from "/src/surfaces/founder-flow/EmailStep";
import { CodeStep } from "/src/surfaces/founder-flow/CodeStep";
import { DraftPasswordStep } from "/src/surfaces/founder-flow/DraftPasswordStep";
import { InterviewStep } from "/src/surfaces/founder-flow/InterviewStep";
import { PlansDesk } from "/src/surfaces/founder-flow/PlansDesk";
import { ProfilePictureStep } from "/src/surfaces/founder-flow/ProfilePictureStep";
import { PlansPocket } from "/src/surfaces/founder-flow/PlansPocket";
const PlanReference = innerWidth < 600 ? PlansPocket : PlansDesk;
import Pilot from "/src/pilot/Pilot";
const query = new URLSearchParams(location.search),
  ref = query.get("ref"),
  kind = ref ?? query.get("pilot");
const model = {
  check: <ProblemConfirm />,
  amendment: <ProblemConfirm />,
  allowance: <ProblemConfirm />,
  connect: <ProblemConfirm />,
  correction: <PositioningStep />,
  plan: (
    <FlowPage pageId="rewards" param="">
      <PlanReference
        campaignId="sample"
        plans={[
          {
            title: "Entry",
            price: "18",
            billing: "month",
            body: "Export receipts",
          },
        ]}
        held={false}
        busy={false}
        onPatch={() => {}}
        onNext={() => {}}
        onRemove={() => {}}
        onAdd={() => {}}
        onBack={() => {}}
      />
    </FlowPage>
  ),
  preview: <ProblemConfirm />,
  profile: <ProfilePictureStep />,
  addition: <ProblemConfirm />,
  stock: <ProblemConfirm />,
  rate: <ProblemConfirm />,
  quote: <ProblemConfirm />,
  checkout: <ProblemConfirm />,
  partner: <ProblemConfirm />,
  request: <EmailStep />,
  demo: <InterviewStep />,
  invite: <InviteClaim />,
  problem: <ProblemConfirm />,
  solution: <SolutionConfirm />,
  website: <ProblemConfirm />,
  reach: (
    <FlowPage pageId="reach" param="reach">
      <ReachScreen token="reach" productName="Paper Kite" viewsCount={1500} />
    </FlowPage>
  ),
  positioning: <PositioningStep />,
  email: <EmailStep />,
  code: <CodeStep />,
  password: <DraftPasswordStep />,
};
createRoot(document.getElementById("root")!).render(
  <MemoryRouter initialEntries={["/draft/" + kind + "/pilot"]}>
    <MotionProvider>
      <Routes>
        <Route
          path={
            ref === "demo" || ref === "profile"
              ? "/draft/:campaignId/pilot"
              : "/draft/:token/pilot"
          }
          element={ref ? model[ref] : <Pilot />}
        />
      </Routes>
    </MotionProvider>
  </MemoryRouter>,
);
