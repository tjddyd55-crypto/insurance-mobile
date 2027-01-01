import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from "react-native";
import { useQuery } from "@tanstack/react-query";

import { AppText, Button, Screen, Stack, TextField, useAppTheme } from "../../design-system";
import { KeyboardAwareModal } from "../../design-system/components/KeyboardAwareModal";
import { getCustomer } from "../customers/customersApi";
import { searchCustomers } from "../customers/customerSearchApi";
import { formatCustomerPhone } from "../customers/customerModel";
import { matchesCustomerPickerQuery } from "../customers/customerPickerSearch";

export type ClaimPersonCustomerFill = {
  name: string;
  ssn: string;
  phone: string;
};

type Props = {
  visible: boolean;
  token: string;
  disabled?: boolean;
  onClose: () => void;
  onSelect: (fill: ClaimPersonCustomerFill) => void;
};

function listRowSubtitle(name: string, birthDate: string | null | undefined, phone: string | null | undefined) {
  const parts = [
    birthDate?.trim() ? birthDate.replace(/-/g, ".") : "",
    phone?.trim() ? formatCustomerPhone(phone) : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "등록 정보 없음";
}

export function ClaimPersonCustomerSearchModal({
  visible,
  token,
  disabled = false,
  onClose,
  onSelect,
}: Props) {
  const theme = useAppTheme();
  const [search, setSearch] = useState("");
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [pickError, setPickError] = useState("");
  const query = useQuery({
    queryKey: ["claim-person-customer-search", token, search.trim()],
    queryFn: () => searchCustomers(token, search, { limit: 30 }),
    enabled: visible && Boolean(token) && search.trim().length >= 1,
  });
  const rows = useMemo(() => {
    const list = query.data ?? [];
    const trimmed = search.trim();
    if (!trimmed) return [];
    return list.filter((row) =>
      matchesCustomerPickerQuery({ name: row.name ?? "", phone: row.phone ?? "" }, trimmed),
    );
  }, [query.data, search]);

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
        name: record.name?.trim() ?? "",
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
          <AppText variant="heading">고객 검색</AppText>
          <AppText variant="caption" color="textSecondary">
            이름 또는 연락처로 검색합니다. 목록에는 주민등록번호가 표시되지 않습니다.
          </AppText>
          <TextField
            label="검색"
            placeholder="이름 · 연락처"
            value={search}
            editable={!disabled && !pendingId}
            onChangeText={(value) => {
              setPickError("");
              setSearch(value);
            }}
            autoFocus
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
              !query.isFetching && search.trim() ? (
                <AppText variant="caption" color="textSecondary" style={styles.empty}>
                  검색 결과가 없습니다.
                </AppText>
              ) : !search.trim() ? (
                <AppText variant="caption" color="textSecondary" style={styles.empty}>
                  검색어를 입력해 주세요.
                </AppText>
              ) : null
            }
            renderItem={({ item }) => {
              const busy = pendingId === item.id;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name} 고객 선택`}
                  disabled={disabled || Boolean(pendingId)}
                  onPress={() => void pick(item.id)}
                  style={[styles.row, { borderBottomColor: theme.colors.border }]}
                >
                  <AppText variant="label">{item.name?.trim() || "이름 없음"}</AppText>
                  <AppText variant="caption" color="textSecondary">
                    {listRowSubtitle(item.name, item.birthDate, item.phone)}
                  </AppText>
                  {busy ? <ActivityIndicator style={styles.rowSpinner} /> : null}
                </Pressable>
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
  body: { flex: 1, minHeight: 360 },
  list: { flex: 1, minHeight: 200 },
  row: { paddingVertical: 10, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  rowSpinner: { marginTop: 4 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  empty: { textAlign: "center", paddingVertical: 16 },
});