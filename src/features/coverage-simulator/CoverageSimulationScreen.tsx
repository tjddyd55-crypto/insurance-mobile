import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '../../auth/AuthProvider';
import { AppHeader } from '../../components/AppHeader';
import { EmptyState } from '../../components/EmptyState';
import { LoadingState } from '../../components/LoadingState';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Button, Screen } from '../../design-system';
import { CoverageAnalysisSaveSection } from './CoverageAnalysisSaveSection';
import { coverageQueryKey } from './CoverageSimulationListScreen';
import { CoverageItemForm } from './CoverageItemForm';
import { CoveragePrimaryButton, CoverageSecondaryButton } from './CoverageSimulatorChrome';
import { CoverageTimeline, CoverageTotalsDock } from './CoverageTimeline';
import { coverageInlineAmountPatch } from './coverageInlineAmount';
import type { CoverageActiveInlineEdit } from './coverageInlineEdit';
import {
  INLINE_EDIT_FOCUS_GUARD_MS,
  commitRegisteredInlineEdit,
  shouldCommitInlineBeforeNextEdit,
  shouldCommitInlineEditOnScroll,
} from './coverageInlineAmountSession';
import { scrollInlineAmountIntoView } from './coverageInlineAmountScroll';
import { useCoverageCustomer } from './CoverageCustomerContext';
import {
  customerChangedThisVisit,
  coverageCustomerNumericId,
  hydrateCoverageCustomer,
  rememberCustomerVisit,
  resolveHeaderSaveCustomer,
  savedSimulationCustomer,
  type CustomerVisitBaseline,
} from './coverageCustomerSession';
import { savedCustomerChipFromPickerRow } from './coverageEditorPresentation';
import { toCoverageCustomerPickerRow } from './coverageCustomerPickerPresentation';
import { getCustomer } from '../customers/customersApi';
import {
  consultationMatchesRouteScenario,
  getConsultation,
  saveConsultation,
} from './consultationRepository';
import { consultationStorage } from './consultationStorage';
import { calculateScenarioPeriodTotals, calculateScenarioTotals, sortItems } from './coverageAnalysis';
import {
  assignCustomer,
  isScenarioRecord,
  insertCoverageItem,
  insertTimeMarker,
  moveScenarioItem,
  removeScenarioItem,
  resetScenarioItems,
  updateCoverageItem,
} from './scenarioEdits';
import { coverageEditorBackPath } from './coverageSimulatorNavigation';
import { discardCoverageDraft, getCoverageDraft, updateCoverageDraft } from './coverageDraftStore';
import { simulatorTheme as theme } from './simulatorTheme';
import type { CoverageScenario, CoverageScenarioItem } from './types';
import { useCoverageShareSession } from './useCoverageShareSession';

type FormState =
  | { type: 'add'; afterOrder: number }
  | { type: 'edit'; item: CoverageScenarioItem }
  | null;

export const DRAFT_SAVE_FIRST = '먼저 저장해 주세요.';

export function CoverageSimulationScreen({ scenarioId }: { scenarioId: string }) {
  const router = useRouter();
  const { fromCustomerId } = useLocalSearchParams<{ fromCustomerId?: string | string[] }>();
  const { user, token } = useAuth();
  const customer = useCoverageCustomer();
  const [customerVisit, setCustomerVisit] = useState<CustomerVisitBaseline>(() =>
    rememberCustomerVisit(null, scenarioId, customer.customerRevision),
  );
  const nextCustomerVisit = rememberCustomerVisit(
    customerVisit,
    scenarioId,
    customer.customerRevision,
  );
  if (nextCustomerVisit !== customerVisit) {
    setCustomerVisit(nextCustomerVisit);
  }
  const customerChanged = customerChangedThisVisit(nextCustomerVisit, customer.customerRevision);
  const userId = user?.id ?? '';
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [...coverageQueryKey(userId), scenarioId],
    queryFn: async () =>
      (await getConsultation(consultationStorage, userId, scenarioId)) ?? getCoverageDraft(scenarioId),
    enabled: Boolean(userId && scenarioId),
  });
  const routeMatchedScenario = consultationMatchesRouteScenario(scenarioId, query.data)
    ? query.data
    : null;
  const savedCustomer = routeMatchedScenario ? savedSimulationCustomer(routeMatchedScenario) : null;
  const savedCustomerId = savedCustomer?.id ?? null;
  const savedCustomerName = savedCustomer?.name ?? null;
  const savedCustomerNumericId = savedCustomerId ? coverageCustomerNumericId(savedCustomerId) : null;
  const savedCustomerDetail = useQuery({
    queryKey: ['coverage-simulator', 'customer', savedCustomerNumericId],
    queryFn: () => {
      if (savedCustomerNumericId == null) {
        throw new Error('고객 id가 없습니다.');
      }
      return getCustomer(token, savedCustomerNumericId);
    },
    enabled: savedCustomerNumericId != null && Boolean(token) && !customerChanged,
    retry: false,
  });
  // 미저장 초안: 첫 '저장' 전까지 저장소 쓰기 없음(자동저장 off), PDF/공유 차단.
  const [draftUnsaved, setDraftUnsaved] = useState(() => getCoverageDraft(scenarioId) != null);
  const draftUnsavedRef = useRef(draftUnsaved);
  const firstSaveRef = useRef(false);
  useEffect(() => () => {
    if (draftUnsavedRef.current) discardCoverageDraft(scenarioId);
  }, [scenarioId]);
  const [form, setForm] = useState<FormState>(null);
  const [activeInlineEdit, setActiveInlineEdit] = useState<CoverageActiveInlineEdit>(null);
  const inlineEditCommitRef = useRef<(() => void) | null>(null);
  const scenarioRef = useRef<CoverageScenario | null>(null);
  const persistChainRef = useRef(Promise.resolve());
  const persistRevisionRef = useRef(0);
  const lastPersistedRevisionRef = useRef(0);
  const scrollRef = useRef<ScrollView>(null);
  const scrollYOffsetRef = useRef(0);
  const keyboardInsetRef = useRef(0);
  const programmaticScrollRef = useRef(false);
  const programmaticScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [notice, setNotice] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);
  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(''), 1800);
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      keyboardInsetRef.current = event.endCoordinates.height;
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardInsetRef.current = 0;
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    const loaded = query.data;
    if (!loaded || !consultationMatchesRouteScenario(scenarioId, loaded) || customerChanged) return;
    const saved = savedSimulationCustomer(loaded);
    if (!saved) return;
    customer.hydrateCustomer(hydrateCoverageCustomer(customer, saved));
  }, [customer, customerChanged, query.data, scenarioId]);

  useEffect(() => {
    if (!savedCustomerId || !savedCustomerDetail.data || customerChanged) return;
    const row = toCoverageCustomerPickerRow(savedCustomerDetail.data);
    customer.hydrateCustomer(savedCustomerChipFromPickerRow(
      { id: savedCustomerId, name: savedCustomerName },
      row,
    ));
  }, [
    customer,
    customerChanged,
    savedCustomerDetail.data,
    savedCustomerId,
    savedCustomerName,
  ]);

  const share = useCoverageShareSession({
    token,
    scenario: query.data ?? null,
    dirty: false,
    persisted: Boolean(query.data) && !draftUnsaved,
    showToast,
    saveScenario: async (next) => {
      const saved = await saveConsultation(consultationStorage, userId, next);
      await queryClient.invalidateQueries({ queryKey: coverageQueryKey(userId) });
      return saved;
    },
  });

  const commitActiveInlineEdit = useCallback((): CoverageScenario | null => {
    if (activeInlineEdit) {
      commitRegisteredInlineEdit(inlineEditCommitRef);
      Keyboard.dismiss();
    }
    return scenarioRef.current;
  }, [activeInlineEdit]);

  const markProgrammaticScroll = useCallback(() => {
    programmaticScrollRef.current = true;
    if (programmaticScrollTimerRef.current) clearTimeout(programmaticScrollTimerRef.current);
    programmaticScrollTimerRef.current = setTimeout(() => {
      programmaticScrollRef.current = false;
    }, INLINE_EDIT_FOCUS_GUARD_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (programmaticScrollTimerRef.current) clearTimeout(programmaticScrollTimerRef.current);
    };
  }, []);

  const commitInlineEditFromUserScroll = useCallback(() => {
    if (!shouldCommitInlineEditOnScroll(programmaticScrollRef.current)) return;
    commitActiveInlineEdit();
  }, [commitActiveInlineEdit]);

  const beforeTimelineInteraction = useCallback(() => {
    commitActiveInlineEdit();
  }, [commitActiveInlineEdit]);

  const scenario = query.data;

  useEffect(() => {
    const incoming = consultationMatchesRouteScenario(scenarioId, query.data) ? query.data : null;
    if (!incoming) return;
    const local = scenarioRef.current;
    if (!local || local.id !== incoming.id) {
      scenarioRef.current = incoming;
      return;
    }
    const localAheadOfLastPersist =
      persistRevisionRef.current > lastPersistedRevisionRef.current;
    if (incoming.updatedAt > local.updatedAt && !localAheadOfLastPersist) {
      scenarioRef.current = incoming;
    }
  }, [query.data, scenarioId]);

  const persist = useCallback((next: CoverageScenario) => {
    const revision = ++persistRevisionRef.current;
    scenarioRef.current = next;
    queryClient.setQueryData([...coverageQueryKey(userId), scenarioId], next);
    if (draftUnsavedRef.current) {
      updateCoverageDraft(next);
      return Promise.resolve();
    }
    const task = persistChainRef.current.then(async () => {
      setNotice('');
      try {
        const saved = await saveConsultation(consultationStorage, userId, next);
        if (persistRevisionRef.current === revision) {
          scenarioRef.current = saved;
          lastPersistedRevisionRef.current = revision;
        }
        await queryClient.invalidateQueries({ queryKey: coverageQueryKey(userId) });
        if (persistRevisionRef.current !== revision && scenarioRef.current) {
          queryClient.setQueryData([...coverageQueryKey(userId), scenarioId], scenarioRef.current);
        } else {
          queryClient.setQueryData([...coverageQueryKey(userId), scenarioId], saved);
        }
      } catch {
        setNotice('보장 분석을 저장하지 못했습니다.');
      }
    });
    persistChainRef.current = task.then(() => undefined, () => undefined);
    return task;
  }, [queryClient, scenarioId, userId]);

  const goBackToOrigin = useCallback(() => {
    if (draftUnsavedRef.current) discardCoverageDraft(scenarioId);
    router.replace(coverageEditorBackPath(query.data, fromCustomerId) as never);
  }, [fromCustomerId, query.data, router, scenarioId]);

  // 하드웨어 뒤로가기: 다른 drawer route에서 push된 경우 Drawer firstRoute(홈)로 새지 않도록 헤더와 동일 경로 사용.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (form) {
          setForm(null);
          return true;
        }
        goBackToOrigin();
        return true;
      });
      return () => sub.remove();
    }, [form, goBackToOrigin]),
  );

  if (query.isLoading) {
    return (
      <View style={styles.root}>
        <AppHeader title="보장 분석" showBack showMenu={false} showBillingStatus={false} />
        <LoadingState message="시뮬레이션을 불러오는 중…" />
      </View>
    );
  }
  if (!scenario) {
    return (
      <View style={styles.root}>
        <AppHeader title="보장 분석" showBack showMenu={false} showBillingStatus={false} />
        <EmptyState title="시뮬레이션을 찾을 수 없습니다." />
      </View>
    );
  }

  const scenarioForWrite = (): CoverageScenario => scenarioRef.current ?? scenario;

  const deleteConfirm = (
    <CoverageItemDeleteDialog
      scenario={scenario}
      deleteId={deleteId}
      onCancel={() => setDeleteId(null)}
      onConfirm={() => {
        const id = deleteId;
        setDeleteId(null);
        setForm(null);
        if (id) void persist(removeScenarioItem(scenarioForWrite(), id));
      }}
    />
  );

  if (form?.type === 'add') {
    return (
      <CoverageItemForm
        mode="add"
        onClose={() => setForm(null)}
        onSelectCoverage={(input) => {
          void persist(insertCoverageItem(scenarioForWrite(), form.afterOrder, input));
          setForm(null);
        }}
        onSelectTimeMarker={(label) => {
          void persist(insertTimeMarker(scenarioForWrite(), form.afterOrder, label));
          setForm(null);
        }}
      />
    );
  }

  if (form?.type === 'edit') {
    return (
      <>
        <CoverageItemForm
          mode="edit"
          item={form.item}
          onClose={() => setForm(null)}
          onSave={(patch) => {
            void persist(updateCoverageItem(scenarioForWrite(), form.item.id, patch));
            setForm(null);
          }}
          onDelete={() => setDeleteId(form.item.id)}
        />
        {deleteConfirm}
      </>
    );
  }

  const items = sortItems(scenario.items);
  const totals = calculateScenarioTotals(scenario);
  const openEdit = (item: CoverageScenarioItem) => {
    const fresh = scenarioForWrite().items.find((entry) => entry.id === item.id);
    setActiveInlineEdit(null);
    setForm({
      type: 'edit',
      item: fresh?.type === 'coverage' ? fresh : item,
    });
  };

  const runWithInlineCommit = (action: () => void) => {
    commitActiveInlineEdit();
    action();
  };

  const editingScenarioTemplate = isScenarioRecord(scenario);

  const saveFromHeader = async () => {
    const committed = commitActiveInlineEdit() ?? scenario;
    if (draftUnsavedRef.current) {
      if (firstSaveRef.current) return;
      firstSaveRef.current = true;
      setSavingCustomer(true);
      setNotice('');
      try {
        const linked = resolveHeaderSaveCustomer({
          explicit: customerChanged,
          context: { id: customer.id, name: customer.name },
          scenario: committed,
        });
        const next = assignCustomer(committed, linked);
        updateCoverageDraft(next);
        const saved = await saveConsultation(consultationStorage, userId, next);
        draftUnsavedRef.current = false;
        setDraftUnsaved(false);
        discardCoverageDraft(scenarioId);
        scenarioRef.current = saved;
        queryClient.setQueryData([...coverageQueryKey(userId), scenarioId], saved);
        await queryClient.invalidateQueries({ queryKey: coverageQueryKey(userId) });
      } catch {
        firstSaveRef.current = false;
        setNotice('보장 분석을 저장하지 못했습니다.');
      } finally {
        setSavingCustomer(false);
      }
      return;
    }
    setSavingCustomer(true);
    setNotice('');
    try {
      if (editingScenarioTemplate) {
        await persist(committed);
      } else {
        const linked = resolveHeaderSaveCustomer({
          explicit: customerChanged,
          context: { id: customer.id, name: customer.name },
          scenario: committed,
        });
        await persist(assignCustomer(committed, linked));
      }
    } finally {
      setSavingCustomer(false);
    }
  };

  const headerSave = (
    <Button
      label="저장"
      size="sm"
      variant="action"
      loading={savingCustomer}
      disabled={savingCustomer}
      onPress={() => void saveFromHeader()}
    />
  );

  return (
    <View style={styles.root}>
      <AppHeader
        title={scenario.title}
        showBack
        showMenu={false}
        showBillingStatus={false}
        rightAction={headerSave}
        onBackPress={goBackToOrigin}
      />
      <Screen padded={false}>
        <View style={styles.body}>
          <KeyboardAvoidingView
            style={styles.body}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 96 : 0}
          >
            <ScrollView
              ref={scrollRef}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
              automaticallyAdjustKeyboardInsets
              onScrollBeginDrag={commitInlineEditFromUserScroll}
              onMomentumScrollBegin={commitInlineEditFromUserScroll}
              onScroll={(event) => {
                scrollYOffsetRef.current = event.nativeEvent.contentOffset.y;
              }}
              scrollEventThrottle={16}
            >
                {editingScenarioTemplate ? null : (
                  <CoverageAnalysisSaveSection
                    notice={notice}
                    onDismissMenu={commitActiveInlineEdit}
                  />
                )}
                {editingScenarioTemplate && notice ? (
                  <Text style={styles.noticeInline}>{notice}</Text>
                ) : null}
                <TouchableWithoutFeedback onPress={commitActiveInlineEdit} accessible={false}>
                  <View>
                    <CoverageTimeline
                      items={items}
                      periods={calculateScenarioPeriodTotals(scenario.items)}
                      totals={totals}
                      compactTotals
                      onEdit={openEdit}
                      activeInlineEdit={activeInlineEdit}
                      onRegisterInlineEditCommit={(commit) => {
                        inlineEditCommitRef.current = commit;
                      }}
                      onBeforeTimelineInteraction={beforeTimelineInteraction}
                      onActiveInlineEditChange={(target) => {
                        if (shouldCommitInlineBeforeNextEdit(activeInlineEdit, target)) {
                          commitActiveInlineEdit();
                        }
                        if (target) {
                          setForm(null);
                        }
                        setActiveInlineEdit(target);
                      }}
                      onInlineAmountEditFocus={(anchorRef) => {
                        scrollInlineAmountIntoView(
                          scrollRef,
                          anchorRef,
                          keyboardInsetRef.current,
                          scrollYOffsetRef.current,
                          markProgrammaticScroll,
                        );
                      }}
                      onInlineAmountCommit={(itemId, field, rawInput) => {
                        const patch = coverageInlineAmountPatch(field, rawInput);
                        void persist(updateCoverageItem(scenarioForWrite(), itemId, patch));
                        setActiveInlineEdit(null);
                      }}
                      onInlineTitleCommit={(itemId, raw) => {
                        void persist(updateCoverageItem(scenarioForWrite(), itemId, { label: raw }));
                        setActiveInlineEdit(null);
                      }}
                      onMove={(itemId, direction) => {
                        void persist(moveScenarioItem(scenarioForWrite(), itemId, direction));
                      }}
                      onRemove={(itemId) => {
                        setDeleteId(itemId);
                      }}
                      onAddAfter={(afterOrder) => {
                        setActiveInlineEdit(null);
                        setForm({ type: 'add', afterOrder });
                      }}
                    />
                  </View>
                </TouchableWithoutFeedback>
            </ScrollView>
          </KeyboardAvoidingView>
          <CoverageTotalsDock totals={totals} />
          <View style={styles.bottom}>
            <View style={styles.bottomBtn}>
              <CoverageSecondaryButton label="초기화" onPress={() => runWithInlineCommit(() => setConfirmReset(true))} />
            </View>
            <View style={styles.bottomBtn}>
              <CoverageSecondaryButton
                label={share.buttonLabel}
                disabled={!share.canShare || share.sharing}
                onPress={() => runWithInlineCommit(() => {
                  if (draftUnsaved) { showToast(DRAFT_SAVE_FIRST); return; }
                  void share.copyShareLink();
                })}
                testID="coverage-share-button"
              />
            </View>
            <View style={styles.bottomBtn}>
              <CoveragePrimaryButton
                label="PDF 미리보기"
                onPress={() =>
                  runWithInlineCommit(() => {
                    if (draftUnsaved) { showToast(DRAFT_SAVE_FIRST); return; }
                    router.push(`/customer-consulting/coverage-simulation/scenarios/${scenario.id}/pdf` as never);
                  })
                }
              />
            </View>
          </View>
        </View>
      </Screen>
      <ConfirmDialog
        open={confirmReset}
        title="작성 내용을 초기화할까요?"
        message="현재 입력한 보장 내용이 모두 기본 상태로 돌아갑니다."
        confirmLabel="초기화"
        cancelLabel="취소"
        tone="danger"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          void persist(resetScenarioItems(scenarioForWrite()));
        }}
      />
      {deleteConfirm}
      {toast ? (
        <View style={styles.toastOverlay} pointerEvents="none">
          <Text style={styles.toast}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
}

function CoverageItemDeleteDialog({
  scenario,
  deleteId,
  onCancel,
  onConfirm,
}: {
  scenario: CoverageScenario;
  deleteId: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const target = scenario.items.find((item) => item.id === deleteId);
  const timeMarker = target?.type === 'time-marker';
  return (
    <ConfirmDialog
      open={deleteId != null}
      title={timeMarker ? '이 시간 구간을 삭제할까요?' : '항목을 삭제할까요?'}
      message={timeMarker ? '삭제 후 되돌릴 수 없습니다.' : '이 항목을 삭제합니다.'}
      confirmLabel="삭제"
      cancelLabel="취소"
      tone="danger"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  body: { flex: 1 },
  content: { padding: 16, paddingBottom: 24, gap: 12 },
  noticeInline: { color: theme.danger, fontSize: 13, marginBottom: 4 },
  toastOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 88,
    alignItems: 'center',
    zIndex: 50,
  },
  toast: {
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    color: '#fff',
    overflow: 'hidden',
    fontSize: 14,
  },
  bottom: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  bottomBtn: { flex: 1 },
});
