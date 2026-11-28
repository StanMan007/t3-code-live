import type { EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { useServerConfigs } from "../../state/entities";
import { HostResourceGauges, useLiveHostResources } from "../HostResourceGauges";
import { ThreadDetailsSection } from "./ThreadDetailsSection";

/** CPU, memory and disk on the machine the thread runs on, colored by whether work there stalls. */
export function ThreadDetailsMachineLoad({
  environmentId,
}: {
  readonly environmentId: EnvironmentId;
}) {
  const gt = useGT();
  const snapshot = useLiveHostResources(environmentId);
  const pressure = useServerConfigs().get(environmentId)?.hostPressure;
  if (snapshot === null) return null;
  return (
    <ThreadDetailsSection
      headingId="thread-details-machine-load-heading"
      title={gt("Machine load")}
      showHeading={false}
    >
      <HostResourceGauges snapshot={snapshot} pressure={pressure} />
    </ThreadDetailsSection>
  );
}
