import { useAtomValue } from "@effect/atom-react";
import { connectionStatusTitle } from "@t3tools/client-runtime/connection";
import type { ServerUpdateState } from "@t3tools/client-runtime/state/server";
import type { EnvironmentMachineKind } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";

import { isElectron } from "~/env";
import { environmentIdsKey } from "~/state/environmentAtomList";
import {
  type EnvironmentPresentation,
  useEnvironmentMachines,
  useEnvironments,
  usePrimaryEnvironmentId,
} from "~/state/environments";
import { environmentUpdateStatesAtom } from "~/state/server";
import {
  resolveServerSelfUpdateCapability,
  resolveServerUpdateStatus,
  type ServerUpdateStatus,
  supportsDesktopAppUpdate,
} from "~/versionSkew";
import {
  ConnectionStatusDot,
  connectionPhaseDotClassName,
  connectionPhasePingClassName,
} from "../ConnectionStatusDot";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { HostResourceGauges, useLiveHostResources } from "../HostResourceGauges";
import {
  serverUpdateStageLabel,
  ServerUpdateAction,
  ServerUpdateProgress,
} from "../ServerUpdateAction";
import { SettingsGroup } from "../settings/SettingsGroup";
import { Badge } from "../ui/badge";
import { SidebarInset } from "../ui/sidebar";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "../WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "../WorkspacePageContainer";
import { WorkspacePageHeader } from "../WorkspacePageHeader";

const IDLE_UPDATE: ServerUpdateState = { status: "idle" };

interface Machine {
  readonly environment: EnvironmentPresentation;
  readonly kind: EnvironmentMachineKind;
  readonly update: ServerUpdateStatus;
}

/** Every saved machine side by side with its live load, plus the T3 updates pending across them. */
export function MachinesPage() {
  const gt = useGT();
  const messages = useMessages();
  const { environments } = useEnvironments();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const kinds = useEnvironmentMachines();
  const sorted = environments.toSorted(
    (left, right) =>
      Number(right.environmentId === primaryEnvironmentId) -
        Number(left.environmentId === primaryEnvironmentId) ||
      left.label.localeCompare(right.label),
  );
  const updateStates = useAtomValue(
    environmentUpdateStatesAtom(environmentIdsKey(sorted.map((entry) => entry.environmentId))),
  );
  const machines = sorted.map((environment, index): Machine => ({
    environment,
    kind: kinds.get(environment.environmentId) ?? "server",
    update: resolveServerUpdateStatus(
      environment.serverConfig,
      updateStates[index] ?? IDLE_UPDATE,
      messages,
    ),
  }));
  const pending = machines.flatMap(({ environment, kind, update }) =>
    update.status === "available" || update.status === "running" || update.status === "failed"
      ? [{ environment, kind, update }]
      : [],
  );

  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel={gt("Machines breadcrumb")}>
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">
                <T>Machines</T>
              </h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer width="expanded" className="min-h-full gap-8">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
              {machines.map((machine) => (
                <MachineCard key={machine.environment.environmentId} machine={machine} />
              ))}
            </div>
            {pending.length > 0 ? (
              <section className="space-y-2.5" aria-labelledby="machines-updates-heading">
                <h2
                  id="machines-updates-heading"
                  className="px-1 text-base font-semibold text-foreground"
                >
                  {gt("Updates")}
                </h2>
                <SettingsGroup>
                  {pending.map((machine) => (
                    <MachineUpdateRow key={machine.environment.environmentId} {...machine} />
                  ))}
                </SettingsGroup>
              </section>
            ) : null}
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}

function MachineCard({ machine: { environment, kind, update } }: { readonly machine: Machine }) {
  const gt = useGT();
  const messages = useMessages();
  const snapshot = useLiveHostResources(environment.environmentId);
  const { connection } = environment;
  const offline = connection.phase === "available" || connection.phase === "offline";
  const status = offline ? gt("Offline") : connectionStatusTitle(connection, messages);
  return (
    <SettingsGroup divided={false} className="flex min-w-0 flex-col gap-3 p-4">
      <div className="flex min-w-0 items-center gap-2">
        <EnvironmentMachineIcon kind={kind} className="size-4 shrink-0 text-muted-foreground" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{environment.label}</h2>
        <ConnectionStatusDot
          tooltipText={status}
          dotClassName={connectionPhaseDotClassName(connection.phase)}
          pingClassName={connectionPhasePingClassName(connection.phase)}
        />
      </div>
      <div className="-mx-2.5 min-h-18">
        {snapshot !== null ? (
          <HostResourceGauges
            snapshot={snapshot}
            pressure={environment.serverConfig?.hostPressure}
          />
        ) : connection.phase === "connected" ? null : (
          <p className="truncate px-2.5 text-xs text-muted-foreground">{status}</p>
        )}
      </div>
      <div className="flex min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 truncate tabular-nums">
          {environment.serverConfig?.environment.serverVersion}
        </span>
        <UpdateChip update={update} />
      </div>
    </SettingsGroup>
  );
}

function UpdateChip({ update }: { readonly update: ServerUpdateStatus }) {
  const gt = useGT();
  const messages = useMessages();
  switch (update.status) {
    case "unknown":
      return null;
    case "current":
      return (
        <Badge variant="outline" size="sm">
          <T>Up to date</T>
        </Badge>
      );
    case "available":
      return (
        <Badge variant="info" size="sm">
          {gt("Update available")}
        </Badge>
      );
    case "running":
      return (
        <Badge variant="info" size="sm">
          {serverUpdateStageLabel(update.stage, messages)}
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="error" size="sm">
          <T>Update failed</T>
        </Badge>
      );
  }
}

function MachineUpdateRow({
  environment,
  kind,
  update,
}: Machine & { readonly update: Exclude<ServerUpdateStatus, { status: "unknown" | "current" }> }) {
  const gt = useGT();
  const { serverConfig } = environment;
  const selfUpdate = resolveServerSelfUpdateCapability(serverConfig);
  const desktopAppUpdate = supportsDesktopAppUpdate(serverConfig);
  const remoteUpdate =
    selfUpdate !== null && (selfUpdate !== "desktop-managed" || desktopAppUpdate);
  const connected = environment.connection.phase === "connected";
  const action =
    update.status === "running" ? null : connected || !remoteUpdate ? (
      <ServerUpdateAction
        environmentId={environment.environmentId}
        serverLabel={environment.label}
        selfUpdate={selfUpdate}
        installation={serverConfig?.environment.capabilities.serverInstallation}
        desktopAppUpdate={desktopAppUpdate}
        targetVersion={update.targetVersion}
        {...(update.status === "failed"
          ? { label: gt("Retry", { $context: "verb, retries the server update" }) }
          : {})}
      />
    ) : (
      <span className="text-xs text-muted-foreground">
        {gt("Reconnect this machine to update")}
      </span>
    );
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <EnvironmentMachineIcon kind={kind} className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{environment.label}</div>
        <div className="truncate text-xs text-muted-foreground tabular-nums">
          {update.fromVersion} → {update.targetVersion}
        </div>
        {update.status === "available" ? null : <ServerUpdateProgress state={update} />}
      </div>
      {action}
    </div>
  );
}
