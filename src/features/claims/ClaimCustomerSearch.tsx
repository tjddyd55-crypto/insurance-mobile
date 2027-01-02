import { claimBirthDate } from "./claimBirthDate";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { AppText, TextField, useAppTheme } from "../../design-system";
import { customerGenderLabel, formatCustomerPhone } from "../customers/customerModel";
import type { CustomerRecord } from "../customers/types";

type Result = Pick<CustomerRecord, "name" | "birthDate" | "gender" | "phone"> & { ssn?: string };

export function ClaimSearchField({ value, onChangeText, disabled, autoFocus }: {
  value: string; onChangeText: (value: string) => void; disabled?: boolean; autoFocus?: boolean;
}) {
  return <TextField label="검색" placeholder="이름 · 연락처" value={value}
    onChangeText={onChangeText} editable={!disabled} autoFocus={autoFocus} />;
}

export function ClaimCustomerResult({ customer, disabled, pending, onPress }: {
  customer: Result; disabled?: boolean; pending?: boolean; onPress: () => void;
}) {
  const theme = useAppTheme();
  const name = customer.name?.trim() || "이름 없음";
  const date = claimBirthDate(customer);
  const details = [
    date ? date.replace(/-/g, ".") : "생년월일 미등록",
    customer.gender ? customerGenderLabel(customer.gender) : "성별 미등록",
    customer.phone?.trim() ? formatCustomerPhone(customer.phone) : "연락처 미등록",
  ].join(" · ");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name + " 고객 선택"}
      accessibilityValue={{ text: details }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.row, { borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface, opacity: pressed ? theme.opacity.pressed : 1 }]}>
      <AppText variant="bodyStrong">{name}</AppText>
      <AppText variant="caption" color="textSecondary">{details}</AppText>
      {pending ? <ActivityIndicator /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { padding: 12, gap: 4, marginBottom: 6, borderWidth: 1, borderRadius: 10 },
});
