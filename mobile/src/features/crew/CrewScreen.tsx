import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Banner, Button, Chip, EmptyState, ErrorState, Loading, Screen, SimulatedChip, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import { CONDITIONS, PERIODS, getConditions, useRequest, type AgeBand, type Condition, type FloodSetting, type Period } from '@/shared/api';
import { AGE_BANDS, DEFAULT_AGE_BAND, type ViewMode } from './types';
import { useCrewData } from './hooks/useCrewData';
import { useMatchFlow } from './hooks/useMatchFlow';
import { useLiveLocation } from './hooks/useLiveLocation';
import { useEtaUpdates } from './hooks/useEtaUpdates';
import { getPosition, nearestOrigin } from '@/shared/location';
import { OperatorBanner, OperatorPicker } from './components/Operator';
import { ChipRow, FormSection } from './components/FormSection';
import { PlacePicker } from './components/PlacePicker';
import { ResultCard, navigateTo } from './components/ResultCard';
import { ExcludedList, MoreList } from './components/ExcludedList';
import { ClockGateBanner } from './components/ClockGateBanner';
import { MapView } from './components/MapView';
import { SavedListBanner } from './components/SavedListBanner';
import { Segmented } from '@/shared/ui/Segmented';

const VIEW_MODES: { value: ViewMode; label: string }[] = [
  { value: 'list', label: 'List' },
  { value: 'map', label: 'Map' },
];

/** A group alert leaves out hospitals this much slower than the best one in it. */
const GROUP_SLOWER_MIN = 15;

const FLOOD_SETTINGS: { value: FloodSetting; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

export function CrewScreen() {
  const { space } = useTheme();
  const { origins, hospitals } = useCrewData();
  const flow = useMatchFlow();
  const [condition, setCondition] = useState<Condition>('heart_attack');
  const [period, setPeriod] = useState<Period>('peak');
  const [ageBand, setAgeBand] = useState<AgeBand>(DEFAULT_AGE_BAND);
  const [originId, setOriginId] = useState<string | null>(null);
  const [mode, setMode] = useState<ViewMode>('list');
  const [editing, setEditing] = useState(true);
  const [operatorId, setOperatorId] = useState<string | null>(null);
  const [flood, setFlood] = useState<FloodSetting>('auto');
  const conditions = useRequest(getConditions);
  const periodChosen = useRef(false);
  const originList = origins.data?.origins ?? [];
  const location = useLiveLocation(originList, setOriginId);
  useEtaUpdates({
    live: location.live,
    alerts: flow.openAlerts,
    origins: originList,
    period,
    flood,
    onSent: flow.setSentEta,
  });

  // Preselect the time of day from the server, unless the crew already picked one.
  const serverPeriod = conditions.data?.period;
  useEffect(() => {
    if (serverPeriod && !periodChosen.current) setPeriod(serverPeriod);
  }, [serverPeriod]);

  const rerankRef = useRef<() => void>(() => {});
  const declinedSeen = useRef(0);
  useEffect(() => {
    const more = flow.declinedIds.length > declinedSeen.current;
    declinedSeen.current = flow.declinedIds.length;
    // a refusal at the door has already re-ranked from that hospital
    const atDoor = flow.declinedIds[flow.declinedIds.length - 1] === flow.fromHospitalId;
    if (more && location.live && !atDoor) rerankRef.current();
  }, [flow.declinedIds, flow.fromHospitalId, location.live]);

  const showResults = !editing && (flow.result !== null || flow.loading || flow.error !== null);

  // Android back button returns from the results to the case form.
  useFocusEffect(
    useCallback(() => {
      if (!showResults) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setEditing(true);
        return true;
      });
      return () => sub.remove();
    }, [showResults]),
  );

  const selectedOrigin = originList.find((o) => o.id === originId) ?? null;
  const ready = originId !== null && !flow.loading;

  if (origins.loading && !origins.data) {
    return (
      <Screen>
        <Loading label="Loading places" />
      </Screen>
    );
  }
  if (origins.error || !origins.data) {
    return (
      <Screen>
        <ErrorState message={origins.error ?? 'Could not load places.'} onRetry={origins.reload} />
      </Screen>
    );
  }

  const match = flow.result;
  // After a refusal the ambulance is at that hospital: searches, map and pre-alerts start from there.
  const at = hospitals.find((h) => h.id === flow.fromHospitalId) ?? null;
  const position = at ? { id: at.id, lat: at.lat, lon: at.lon, label: at.name } : selectedOrigin;
  const alertOrigin = flow.fromHospitalId ? undefined : (originId ?? undefined);
  // With live location on, a re-rank starts from where the ambulance is now.
  const rerank = async () => {
    if (!originId) return;
    let from = originId;
    let fromHospitalId = flow.fromHospitalId;
    if (location.live) {
      try {
        const near = nearestOrigin(await getPosition(), originList);
        if (near) {
          from = near.origin.id;
          fromHospitalId = null;
          setOriginId(from);
        }
      } catch {
        // No fix just now. Rank from the last known point.
      }
    }
    flow.run(condition, from, period, { rerank: true, fromHospitalId, flood });
  };
  rerankRef.current = rerank;
  const retry = () => (flow.declinedIds.length > 0 || flow.fromHospitalId ? rerank() : find());
  const placeName = (id?: string) =>
    origins.data?.presets.find((p) => p.origin_id === id)?.label ?? originList.find((o) => o.id === id)?.label ?? 'a chosen point';
  const madeFor = (m: NonNullable<typeof match>) => {
    const from = hospitals.find((h) => h.id === m.request.from_hospital_id)?.name ?? placeName(m.request.origin_id);
    return `${from}, ${PERIODS.find((p) => p.value === m.request.period)?.label.toLowerCase()}`;
  };
  const declinedCount = flow.declinedIds.length;
  const allDeclined =
    match !== null &&
    declinedCount > 0 &&
    (match.results.length === 0 || match.results.every((r) => flow.replyStates[r.hospital_id] === 'declined'));
  const er = match?.clock_gate.stabilise_status === 'ok' ? match.clock_gate.stabilise_at : null;
  const place = at ? `now at ${at.name}` : location.live
    ? 'your location'
    : (origins.data.presets.find((p) => p.origin_id === originId)?.label ?? selectedOrigin?.label ?? 'chosen point');
  const summary = `${CONDITIONS.find((c) => c.value === condition)?.label}, ${place}`;
  const when = `${PERIODS.find((p) => p.value === period)?.label}, age ${ageBand}`;
  const find = () => {
    if (!originId) return;
    setEditing(false);
    setMode('list');
    flow.run(condition, originId, period, { flood });
  };

  if (!showResults) {
    return (
      <Screen
        key="form"
        scroll
        footer={
          <Button label={originId ? 'Find hospitals' : 'Choose a place first'} icon="hospital" onPress={find} disabled={!ready} fullWidth />
        }
      >
        <View style={{ gap: space['2'] }}>
          <Text variant="title">New emergency</Text>
          <SimulatedChip label="Simulated availability and traffic" />
        </View>

        <FormSection title="What happened">
          <ChipRow>
            {CONDITIONS.map((c) => (
              <Chip key={c.value} label={c.label} icon={c.icon} selected={condition === c.value} onPress={() => setCondition(c.value)} />
            ))}
          </ChipRow>
        </FormSection>

        <FormSection title="Where is the patient">
          <PlacePicker
            presets={origins.data.presets}
            origins={originList}
            hospitals={hospitals}
            selectedId={originId}
            onSelect={(id) => {
              location.stop();
              setOriginId(id);
            }}
            location={location}
            onUseLocation={location.locate}
          />
        </FormSection>

        <FormSection title="Time of day">
          <ChipRow>
            {PERIODS.map((p) => (
              <Chip
                key={p.value}
                label={p.label}
                selected={period === p.value}
                onPress={() => {
                  periodChosen.current = true;
                  setPeriod(p.value);
                }}
              />
            ))}
          </ChipRow>
        </FormSection>

        <FormSection title="Monsoon">
          <ChipRow>
            {FLOOD_SETTINGS.map((f) => (
              <Chip key={f.value} label={f.label} selected={flood === f.value} onPress={() => setFlood(f.value)} />
            ))}
          </ChipRow>
          <Text variant="caption" tone="muted">
            {typeof conditions.data?.rain_mm_h === 'number'
              ? `Rain now ${conditions.data.rain_mm_h} mm per hour (${conditions.data.source.replace('-', ' ')}). Auto has flood routing ${conditions.data.flood_mode ? 'on' : 'off'}.`
              : 'No rain reading right now.'}
          </Text>
        </FormSection>

        <FormSection title="Ambulance belongs to (optional)">
          <OperatorPicker hospitals={hospitals} selectedId={operatorId} onSelect={setOperatorId} />
        </FormSection>

        <FormSection title="Patient age (sent with the pre-alert)">
          <ChipRow>
            {AGE_BANDS.map((a) => (
              <Chip key={a} label={a} selected={ageBand === a} onPress={() => setAgeBand(a)} />
            ))}
          </ChipRow>
        </FormSection>
      </Screen>
    );
  }

  // The best hospital still worth asking: not one that declined or is silent.
  const bestOpen = match?.results.find((x) => !['declined', 'no_reply'].includes(flow.replyStates[x.hospital_id] ?? ''));
  // Sending the top choice again, silent or not, needs no reason.
  const topNotDeclined = match?.results.find((x) => flow.replyStates[x.hospital_id] !== 'declined');
  const nextState = bestOpen ? flow.replyStates[bestOpen.hospital_id] : undefined;
  const next =
    match && bestOpen && (nextState === undefined || nextState === 'cancelled')
      ? { name: bestOpen.name, onPress: () => flow.sendPrealert(bestOpen, match.request.condition, alertOrigin, ageBand) }
      : undefined;

  const destination = hospitals.find((h) => h.id === flow.destinationId) ?? null;
  // The top three worth asking together. Those already being asked are not sent a second alert.
  const askable = (match?.results ?? []).filter((r) => flow.replyStates[r.hospital_id] !== 'declined' && r.specialist !== 'off_duty');
  const group = askable.filter((r) => r.time_typical_min - askable[0].time_typical_min <= GROUP_SLOWER_MIN).slice(0, 3);
  const toAlert = destination ? [] : group.filter((r) => !['waiting', 'accepted'].includes(flow.replyStates[r.hospital_id] ?? ''));
  const sending = Object.values(flow.sendStates).includes('sending');
  const alertGroup = () => {
    if (!match) return;
    for (const r of toAlert) {
      flow.sendPrealert(r, match.request.condition, alertOrigin, ageBand, { many: group.length > 1 });
    }
  };

  return (
    <Screen
      key="results"
      scroll
      header={
        <View style={{ gap: space['1'] }}>
          <Button label="Change case" variant="quiet" onPress={() => setEditing(true)} />
          <Text variant="heading">{summary}</Text>
          <Text variant="caption" tone="muted">{when}</Text>
        </View>
      }
    >
      <View style={{ gap: space['3'] }}>
        {flow.loading ? <Loading label="Ranking hospitals" /> : null}
        {flow.error ? <ErrorState message={flow.error} onRetry={retry} /> : null}
        {flow.refusalUnsaved && !flow.loading ? (
          <Text variant="caption" tone="alert">Refusal not recorded. The server could not be reached.</Text>
        ) : null}
        {destination ? (
          <>
            <Banner
              tone="ready"
              icon="check"
              title={er && destination.id !== er.hospital_id ? `${destination.name} accepted` : `Go to ${destination.name}`}
              body={
                er && destination.id !== er.hospital_id
                  ? `Stabilise at ${er.name} first, then transfer here. Other alerts are cancelled.`
                  : 'They accepted. Other alerts are cancelled.'
              }
            />
            <Button label="Navigate in Google Maps" icon="route" fullWidth onPress={() => navigateTo(destination)} />
          </>
        ) : null}
        {match && !flow.loading ? (
          <>
            {flow.savedAt !== null ? <SavedListBanner at={flow.savedAt} madeFor={madeFor(match)} onRetry={retry} /> : null}
            {match.flood_mode ? <Banner tone="caution" title="Monsoon routing is on" /> : null}
            {operatorId && operatorId !== flow.fromHospitalId ? (
              <OperatorBanner name={hospitals.find((h) => h.id === operatorId)?.name ?? operatorId} hospitalId={operatorId} results={match.results} more={match.more} />
            ) : null}
            <Segmented options={VIEW_MODES} value={mode} onChange={setMode} />
            {declinedCount > 0 ? (
              <Text variant="caption" tone="muted">
                {`${declinedCount} ${declinedCount === 1 ? 'hospital' : 'hospitals'} declined so far`}
              </Text>
            ) : null}
            {allDeclined ? <EmptyState title="No hospital accepted" body="Call the dispatcher." /> : null}
            {match.results.length === 0 && declinedCount === 0 ? (
              <EmptyState
                title="No listed hospital can take this case"
                body="No listed hospital has a registry claim for this service. Call the dispatcher."
              />
            ) : null}
            {match.results.length > 0 && mode === 'map' && position ? (
              <MapView hospitals={hospitals} origin={position} results={match.results} more={match.more} stabiliseId={er?.hospital_id} />
            ) : (
              <>
                <ClockGateBanner
                  match={match}
                  sendState={er ? flow.sendStates[er.hospital_id] : undefined}
                  replyState={er ? flow.replyStates[er.hospital_id] : undefined}
                  onPrealertStabilise={() => er && flow.sendPrealert(er, match.request.condition, alertOrigin, ageBand, { stabilise: true })}
                  onRerank={rerank}
                />
                {match.results.length > 0 ? (
                  <Text variant="caption" tone="muted">Ranked by travel time and how sure we are of the service. Times are usual to slow road time.</Text>
                ) : null}
                {toAlert.length > 0 ? (
                  <Button
                    label={toAlert.length === 1 ? `Alert ${toAlert[0].name}` : `Alert the top ${toAlert.length} at once`}
                    icon="bell"
                    onPress={alertGroup}
                    loading={sending}
                    fullWidth
                  />
                ) : null}
                {match.results.map((r, i) => (
                  <ResultCard
                    key={r.hospital_id}
                    result={r}
                    destination={hospitals.find((h) => h.id === r.hospital_id)}
                    best={!er && r.hospital_id === match.results.find((x) => flow.replyStates[x.hospital_id] !== 'declined')?.hospital_id}
                    sendState={flow.sendStates[r.hospital_id]}
                    replyState={flow.replyStates[r.hospital_id]}
                    onRerank={rerank}
                    onSend={(reason) => flow.sendPrealert(r, match.request.condition, alertOrigin, ageBand, { reason })}
                    needsReason={r.hospital_id !== bestOpen?.hospital_id && r.hospital_id !== topNotDeclined?.hospital_id}
                    next={next}
                    quiet={toAlert.length > 0}
                    onRefused={() => originId && flow.refuse(r.hospital_id, match.request.condition, originId, period, ageBand, flood)}
                    floodMode={match.flood_mode}
                  />
                ))}
                <MoreList items={match.more ?? []} />
                <ExcludedList items={match.excluded} />
              </>
            )}
          </>
        ) : null}
      </View>
    </Screen>
  );
}
