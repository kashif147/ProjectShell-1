import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Spin, Tag, Typography } from "antd";
import { Checkbox } from "../../ui/checkbox";
import { Radio } from "../../ui/radio";
import { Drawer } from "../../ui/drawer";
import { message } from "../../ui/feedback";
import { MergeCellsOutlined } from "@ant-design/icons";
import { useSelector } from "react-redux";
import axios from "axios";
import { formatMembershipMovementLabel } from "../../utils/membershipMovementLabels";

const { Text } = Typography;

const SECTION_ORDER = ["Personal", "Professional", "Subscription"];

function membershipCategoryCompareKey(s) {
  if (s == null || s === "") return "";
  return String(s).trim().toLowerCase().replace(/\s+/g, " ");
}

function resolveMembershipCategoryLabel(raw, categoryOptions = []) {
  const str = raw == null || raw === "" ? "" : String(raw).trim();
  if (!str) return null;

  if (!Array.isArray(categoryOptions) || categoryOptions.length === 0) {
    return str;
  }

  const byId = categoryOptions.find(
    (o) => String(o.value) === str || String(o.key) === str,
  );
  if (byId?.label) return byId.label;

  const key = membershipCategoryCompareKey(str);
  const byLabel = categoryOptions.find(
    (o) => o.label && membershipCategoryCompareKey(o.label) === key,
  );
  if (byLabel?.label) return byLabel.label;

  return str;
}

function formatFieldDisplayValue(field, value, categoryOptions) {
  if (value == null || value === "") return "—";
  if (field.path === "subscriptionDetails.membershipCategory") {
    return resolveMembershipCategoryLabel(value, categoryOptions) || "—";
  }
  if (field.path === "subscriptionDetails.membershipMovement") {
    return formatMembershipMovementLabel(value) || "—";
  }
  return value;
}

function groupFieldsBySection(fields = []) {
  const map = new Map();
  const seenPaths = new Set();
  for (const field of fields) {
    if (!field?.path || seenPaths.has(field.path)) continue;
    seenPaths.add(field.path);
    const sectionLabel = field.sectionLabel || "Other";
    if (!map.has(sectionLabel)) map.set(sectionLabel, []);
    map.get(sectionLabel).push(field);
  }
  return SECTION_ORDER.filter((label) => map.has(label)).map((sectionLabel) => ({
    sectionLabel,
    fields: map.get(sectionLabel),
  }));
}

function buildInitialChoices(fields = []) {
  const choices = {};
  for (const field of fields) {
    if (field.displayOnly) continue;
    choices[field.path] = field.defaultSource || "APPLICATION";
  }
  return choices;
}

function renderFieldValue(field, value, categoryOptions) {
  if (value == null || value === "") return "—";
  return formatFieldDisplayValue(field, value, categoryOptions);
}

function shouldShowApplicationColumnHint(field) {
  const hint = String(field?.applicationColumnHint || "").trim();
  const label = String(field?.label || "").trim();
  const value = String(field?.applicationValue ?? "").trim();
  if (!hint) return false;
  if (hint.toLowerCase() === label.toLowerCase()) return false;
  const hintLower = hint.toLowerCase();
  if (value.toLowerCase().startsWith(`${hintLower}:`)) return false;
  if (value.toLowerCase().startsWith(hintLower)) return false;
  return true;
}

const DuplicateProfileMergeDrawer = ({
  open,
  onClose,
  applicationId,
  profileId,
  onConfirm,
  confirming = false,
  mode = "application",
  sourceProfileId,
  targetProfileId,
}) => {
  const baseURL = process.env.REACT_APP_PROFILE_SERVICE_URL;
  const isProfileMode = mode === "profile";
  const [loading, setLoading] = useState(false);
  const [compareData, setCompareData] = useState(null);
  const [choices, setChoices] = useState({});
  const [masterProfileId, setMasterProfileId] = useState(
    () => sourceProfileId || null,
  );
  const { membershipCategoryOptions } = useSelector((state) => state.lookups);

  useEffect(() => {
    if (open && sourceProfileId) {
      setMasterProfileId(sourceProfileId);
    }
  }, [open, sourceProfileId]);

  const absorbedProfileId = useMemo(() => {
    if (!sourceProfileId || !targetProfileId || !masterProfileId) return null;
    return String(masterProfileId) === String(sourceProfileId)
      ? targetProfileId
      : sourceProfileId;
  }, [sourceProfileId, targetProfileId, masterProfileId]);

  const leftColumnLabel = isProfileMode ? "Master Profile" : "Application Details";
  const rightColumnLabel = isProfileMode
    ? "Profile Merging In"
    : "Member's Details";
  const introText = isProfileMode
    ? "Select the master profile using the radio in the column header. Columns stay fixed; the tag shows which profile is kept and which merges in. Tick the value to keep for each field."
    : "Tick the value to keep for each field. The application form updates immediately with your selections. On approval, the active subscription is cancelled and a new one is created from the merged details.";

  const authHeaders = useCallback(() => {
    const token = localStorage.getItem("token");
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  }, []);

  const loadCompareData = useCallback(async () => {
    const compareUrl = isProfileMode
      ? sourceProfileId && targetProfileId
        ? `${baseURL}/profile/${sourceProfileId}/duplicate-merge-compare/${targetProfileId}`
        : null
      : applicationId && profileId
        ? `${baseURL}/applications/${applicationId}/duplicate-merge-compare/${profileId}`
        : null;

    if (!compareUrl) return;
    setLoading(true);
    try {
      const response = await axios.get(compareUrl, { headers: authHeaders() });
      const payload = response.data?.data || response.data;
      setCompareData(payload);
      setChoices(buildInitialChoices(payload?.fields || []));
    } catch (error) {
      message.error(
        error.response?.data?.error?.message ||
          error.response?.data?.message ||
          "Failed to load merge comparison",
      );
      onClose?.();
    } finally {
      setLoading(false);
    }
  }, [
    applicationId,
    profileId,
    sourceProfileId,
    targetProfileId,
    baseURL,
    authHeaders,
    onClose,
    isProfileMode,
  ]);

  useEffect(() => {
    if (!open) return;
    loadCompareData();
  }, [open, loadCompareData]);

  const leftProfileSummary =
    compareData?.sourceProfileSummary || compareData?.leftProfileSummary || {};
  const rightProfileSummary =
    compareData?.targetProfileSummary || compareData?.rightProfileSummary || {};

  const renderProfileColumnHeader = (profileId, summary) => {
    if (!profileId) return null;
    const isMaster = String(masterProfileId) === String(profileId);
    return (
      <label className="duplicate-merge-header-profile">
        <Radio
          checked={isMaster}
          onChange={() => setMasterProfileId(profileId)}
        />
        <span className="duplicate-merge-header-profile__details">
          <Tag
            className={`duplicate-merge-header-profile__tag${
              isMaster
                ? " duplicate-merge-header-profile__tag--master"
                : " duplicate-merge-header-profile__tag--merging"
            }`}
          >
            {isMaster ? "Master Profile - Keep" : "Merging In"}
          </Tag>
          <span className="duplicate-merge-header-profile__name">
            {summary?.name || "—"}
            {summary?.membershipNumber
              ? ` (${summary.membershipNumber})`
              : ""}
          </span>
        </span>
      </label>
    );
  };

  const handleConfirm = () => {
    if (isProfileMode) {
      onConfirm?.({
        mergeFieldChoices: choices,
        masterProfileId,
        absorbedProfileId,
      });
      return;
    }
    onConfirm?.(choices);
  };

  const handleChoiceChange = (path, source) => {
    setChoices((prev) => ({ ...prev, [path]: source }));
  };

  const fields = compareData?.fields || [];
  const groupedSections = useMemo(
    () => groupFieldsBySection(fields),
    [fields],
  );

  return (
    <Drawer
      className="duplicate-profile-merge-drawer"
      title="Merge Profile"
      open={open}
      onClose={onClose}
      width="min(96vw, 1100px)"
      zIndex={1100}
      destroyOnClose
      footer={
        <>
          <Button className="butn secoundry-btn" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="primary"
            className="butn primary-btn duplicate-merge-confirm-btn"
            icon={<MergeCellsOutlined />}
            loading={confirming}
            disabled={loading || !fields.length}
            onClick={handleConfirm}
          >
            Merge
          </Button>
        </>
      }
    >
      <Spin spinning={loading || confirming}>
        <Text type="secondary" className="duplicate-merge-intro">
          {introText}
        </Text>

        <div className="duplicate-merge-compare-panel">
          <div className="duplicate-merge-compare-header">
            <div className="duplicate-merge-header-spacer" />
            {isProfileMode ? (
              <>
                <div className="duplicate-merge-header-app">
                  {renderProfileColumnHeader(sourceProfileId, leftProfileSummary)}
                </div>
                <div className="duplicate-merge-header-member">
                  {renderProfileColumnHeader(targetProfileId, rightProfileSummary)}
                </div>
              </>
            ) : (
              <>
                <div className="duplicate-merge-header-app">{leftColumnLabel}</div>
                <div className="duplicate-merge-header-member">{rightColumnLabel}</div>
              </>
            )}
          </div>

          <div className="duplicate-merge-compare-body">
            {groupedSections.map((section) => (
              <div key={section.sectionLabel} className="duplicate-merge-section">
                <div className="duplicate-merge-section-header">
                  {section.sectionLabel}
                </div>
                {section.fields.map((field) => {
                  const selected =
                    choices[field.path] || field.defaultSource || "APPLICATION";
                  return (
                    <div
                      key={field.path}
                      className={`duplicate-merge-compare-row${
                        field.hasConflict
                          ? " duplicate-merge-compare-row--conflict"
                          : ""
                      }`}
                    >
                      <div className="duplicate-merge-col-field">
                        <span className="duplicate-merge-field-name">
                          {field.label}
                        </span>
                      </div>

                      <div className="duplicate-merge-col-app">
                        {field.displayOnly && field.profileOnly ? (
                          <span className="duplicate-merge-value-text duplicate-merge-value-text--empty">
                            —
                          </span>
                        ) : (
                          <label className="duplicate-merge-value-option">
                            {!field.displayOnly && (
                              <Checkbox
                                checked={selected === "APPLICATION"}
                                onChange={() =>
                                  handleChoiceChange(field.path, "APPLICATION")
                                }
                              />
                            )}
                            <span className="duplicate-merge-value-text">
                              {shouldShowApplicationColumnHint(field) ? (
                                <span className="duplicate-merge-value-hint">
                                  {field.applicationColumnHint}:{" "}
                                </span>
                              ) : null}
                              {renderFieldValue(
                                field,
                                field.applicationValue,
                                membershipCategoryOptions,
                              )}
                            </span>
                          </label>
                        )}
                      </div>

                      <div className="duplicate-merge-col-member">
                        {field.displayOnly && field.applicationOnly ? (
                          <span className="duplicate-merge-value-text duplicate-merge-value-text--empty">
                            —
                          </span>
                        ) : (
                          <label className="duplicate-merge-value-option">
                            {!field.displayOnly && (
                              <Checkbox
                                checked={selected === "PROFILE"}
                                onChange={() =>
                                  handleChoiceChange(field.path, "PROFILE")
                                }
                              />
                            )}
                            <span className="duplicate-merge-value-text">
                              {renderFieldValue(
                                field,
                                field.profileValue,
                                membershipCategoryOptions,
                              )}
                            </span>
                          </label>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </Spin>
    </Drawer>
  );
};

export default DuplicateProfileMergeDrawer;
