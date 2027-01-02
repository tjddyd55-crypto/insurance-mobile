import { apiRequest } from "../../api/client";
import { claimBirthDate } from "./claimBirthDate";
import { ClaimCustomerResult, ClaimSearchField } from "./ClaimCustomerSearch";
import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, View } from "react-native";
import { useQuery } from "@tanstack/react-query";

import { AppText, Button, Screen, Stack } from "../../design-system";
import { KeyboardAwareModal } from "../../design-system/components/KeyboardAwareModal";
import { getCustomer } from "../customers/customersApi";
import { searchCustomers } from "../customers/customerSearchApi";
import { matchesCustomerPickerQuery } from "../customers/customerPickerSearch";

export type ClaimPersonCustomerFill = {
  customerId: number;
  name: string;
  ssn: string;
  birthDate?: string;
  phone: string;
};

type Props = {
  relatedTo?: number | null;
  visible: boolean;
  token: string;
  disabled?: boolean;
  onClose: () => void;
  onSelect: (fill: ClaimPersonCustomerFill) => void;
};


export function ClaimPersonCustomerSearchModal({
  relatedTo,
  visible,
  token,
  disabled = false,
  onClose,
  onSelect,
}: Props) {
  const [search, setSearch] = useState("");
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [pickError, setPickError] = useState("");
  const query = useQuery({
    queryKey: ["claim-person-customer-search", token, relatedTo, search.trim()],
    queryFn: async () => {
      if (!relatedTo) return searchCustomers(token, search, { limit: 30 });
      const base = `/api/customers/${relatedTo}`;
      const [relations, groups] = await Promise.all([
        apiRequest<{ relatedCustomerId: number }[]>(base + "/relations", { token }),
        apiRequest<{ members: { customerId: number }[] }[]>(base + "/relation-groups", { token }),
      ]);
      const ids = new Set([...relations.map(r => Number(r.relatedCustomerId)),
        ...groups.flatMap(g => g.members.map(m => Number(m.customerId)))]);
      ids.delete(Number(relatedTo));
      return Promise.all([...ids].filter(id => id > 0).map(id => getCustomer(token, id)));
    },
    enabled: visible && Boolean(token) && Boolean(relatedTo || search.trim()),
  });
  const rows = useMemo(() => {
    const list = query.data ?? [];
    const trimmed = search.trim();
    if (!trimmed) return relatedTo ? list : [];
    return list.filter((row) =>
      matchesCustomerPickerQuery({ name: row.name ?? "", phone: row.phone ?? "" }, trimmed),
    );
  }, [query.data, search, relatedTo]);

  const close = () => {
    if (pendingId) return;
    setSearch("");
    setPickError("");
    onClose();
  };

  const pick = async (customerId: number) => {
    if (disabled || pendingId) return;
    setPickError("");
    setPendingId(customerId);
    try {
      const record = await getCustomer(token, customerId);
      onSelect({
        customerId,
        name: record.name?.trim() ?? "",
        birthDate: claimBirthDate(record),
        ssn: record.ssn?.trim() ?? "",
        phone: record.phone?.trim() ?? "",
      });
      setSearch("");
      onClose();
    } catch (error) {
      setPickError(error instanceof Error ? error.message : "고객 정보를 불러오지 못했습니다.");
    } finally {
      setPendingId(null);
    }
  };

  return (
    <KeyboardAwareModal visible={visible} animationType="slide" onRequestClose={close}>
      <Screen scroll={false}>
        <Stack gap="sm" style={styles.body}>
          <AppText variant="heading">{relatedTo ? "연계고객" : "고객 검색"}</AppText>
          <AppText variant="caption" color="textSecondary">
            이름 또는 연락처로 검색합니다. 목록에는 주민등록번호가 표시되지 않습니다.
          </AppText>
          <ClaimSearchField
            value={search}
            disabled={disabled || Boolean(pendingId)}
            onChangeText={(value) => {
              setPickError("");
              setSearch(value);
            }}
            autoFocus={!relatedTo}
          />
          {query.isFetching ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator />
              <AppText variant="caption">고객을 검색하는 중…</AppText>
            </View>
          ) : null}
          {query.isError ? (
            <AppText color="danger">고객 검색에 실패했습니다.</AppText>
          ) : null}
          {pickError ? <AppText color="danger">{pickError}</AppText> : null}
          <FlatList
            data={rows}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            ListEmptyComponent={
              !query.isFetching && (relatedTo || search.trim()) ? (
                <AppText variant="caption" color="textSecondary" style={styles.empty}>
                  검색 결과가 없습니다.
                </AppText>
              ) : !relatedTo && !search.trim() ? (
                <AppText variant="caption" color="textSecondary" style={styles.empty}>
                  검색어를 입력해 주세요.
                </AppText>
              ) : null
            }
            renderItem={({ item }) => {
              const busy = pendingId === item.id;
              return (
                <ClaimCustomerResult customer={item} pending={busy}
                  disabled={disabled || Boolean(pendingId)} onPress={() => void pick(item.id)} />
              );
            }}
          />
          <Button label="닫기" variant="secondary" disabled={Boolean(pendingId)} onPress={close} />
        </Stack>
      </Screen>
    </KeyboardAwareModal>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, minHeight: 0 },
  list: { flex: 1, minHeight: 0 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  empty: { textAlign: "center", paddingVertical: 16 },
});