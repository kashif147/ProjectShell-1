import React, { useEffect, useRef, useState } from "react";
import { Row, Col, Spin } from "antd";
import { Select } from "../../ui/select";
import { Checkbox } from "../../ui/checkbox";
import MyInput from "../common/MyInput";
import CustomSelect from "../common/CustomSelect";
import GroupPicker from "./GroupPicker";
import { searchIssueDesignations } from "../../services/issuesApi";
import { useTeamUserOptions, withSelectedUserOption } from "../../hooks/useTeamUsers";

/**
 * IR (Industrial Relations) discriminator field set -
 * backend/issue-service/models/issue.ir.model.js. Same controlled `values`/`onChange(field,
 * value)` contract as the other 3 field-set components - see ComplaintFields.jsx's header
 * comment.
 *
 * Issue Designation is an async-search-only dropdown backed by
 * GET /issue-designations?search= (issue-service's thin proxy over user-service's Lookup
 * system) - there is no "fetch all" endpoint for this lookup, so it can't use the plain
 * static-options CustomSelect used elsewhere on this form; it uses antd's Select directly
 * with `showSearch` + `onSearch`, debounced.
 *
 * Case Type ties this component to the Group-linking feature (GroupPicker.jsx,
 * profile-service's Group model): per the requirements doc, "Members: Grid of contacts, to
 * be used if IR Case Type = Group" - the doc's own "single, group and national issues"
 * framing (Logging an Issue intro) is why NATIONAL is treated the same as GROUP here (both
 * are multi-member scenarios), while INDIVIDUAL keeps the plain single/multi member link
 * that already lives on the host page (CasesDetails.js / CreateCasesDrawer.jsx) unchanged.
 * The resulting groupId is a base-Issue-schema field, not IR-specific - see
 * issueOptions.js's TYPE_FIELDS.IR/buildIssueUpdatePayload for how it's carried.
 */
function IrFields({
  values = {},
  onChange,
  disabled = false,
  caseTypeOptions = [],
  userLabels = {},
}) {
  const { options: teamUserOptions } = useTeamUserOptions("issues-ir");
  const resolvedByOptions = withSelectedUserOption(
    teamUserOptions,
    values.resolvedByUserId,
    userLabels[values.resolvedByUserId],
  );
  const [designationOptions, setDesignationOptions] = useState(() =>
    values.issueDesignationLabel
      ? [{ value: values.issueDesignation, label: values.issueDesignationLabel }]
      : [],
  );
  const [searching, setSearching] = useState(false);
  const searchTimeoutRef = useRef(null);
  const requestIdRef = useRef(0);

  useEffect(
    () => () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    },
    [],
  );

  // Self-heal the label for an already-saved issueDesignation id (e.g. loaded from an
  // existing issue) - GET /issues/:id only returns the raw Lookup id, not a display name,
  // and there is no by-id fetch on this proxy, only search. An empty query returns every
  // designation unfiltered (see issue-service's searchIssueDesignations), so this is the
  // only way to resolve id -> label without the user re-searching.
  useEffect(() => {
    if (!values.issueDesignation || values.issueDesignationLabel) return;
    let cancelled = false;
    searchIssueDesignations("")
      .then((results) => {
        if (cancelled) return;
        const rows = Array.isArray(results) ? results : [];
        const match = rows.find((row) => String(row.id) === String(values.issueDesignation));
        if (match) {
          setDesignationOptions((prev) => {
            const exists = prev.some((o) => o.value === match.id);
            return exists ? prev : [...prev, { value: match.id, label: match.displayName || match.code }];
          });
          onChange("issueDesignationLabel", match.displayName || match.code || null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values.issueDesignation]);

  const runSearch = (query) => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(async () => {
      const requestId = ++requestIdRef.current;
      setSearching(true);
      try {
        const results = await searchIssueDesignations(query);
        if (requestId !== requestIdRef.current) return;
        const rows = Array.isArray(results) ? results : [];
        setDesignationOptions(
          rows.map((row) => ({
            value: row.id,
            label: row.displayName || row.code || row.id,
          })),
        );
      } catch {
        if (requestId === requestIdRef.current) setDesignationOptions([]);
      } finally {
        if (requestId === requestIdRef.current) setSearching(false);
      }
    }, 300);
  };

  return (
    <div className="form-section issue-type-fields-section">
      <h3 className="section-title">Industrial Relations Details</h3>

      <Row gutter={16}>
        <Col span={12}>
          <MyInput
            label="Case File Number"
            name="caseFileNumber"
            value={values.caseFileNumber || ""}
            disabled
            placeholder="Auto-generated"
          />
        </Col>
        <Col span={12}>
          <CustomSelect
            label="Case Type"
            name="caseType"
            value={values.caseType || "INDV"}
            onChange={(e) => onChange("caseType", e.target.value)}
            options={caseTypeOptions}
            disabled={disabled}
            allowClear={false}
            isIDs
          />
        </Col>
      </Row>

      <Row gutter={16}>
        <Col span={24}>
          <div className="my-input-wrapper">
            <label className="my-input-label">
              Issue Designation <span className="required-star">*</span>
            </label>
            <Select
              showSearch
              value={values.issueDesignation || undefined}
              placeholder="Search issue designation..."
              filterOption={false}
              notFoundContent={searching ? <Spin size="small" /> : null}
              onSearch={runSearch}
              onFocus={() => runSearch("")}
              onChange={(value, option) => {
                onChange("issueDesignation", value || null);
                onChange("issueDesignationLabel", option?.label || null);
              }}
              options={designationOptions}
              disabled={disabled}
              allowClear
              onClear={() => {
                onChange("issueDesignation", null);
                onChange("issueDesignationLabel", null);
              }}
              style={{ width: "100%" }}
            />
          </div>
        </Col>
      </Row>

      {(values.caseType === "GROUP" || values.caseType === "NATIONAL") && (
        <Row gutter={16}>
          <Col span={24}>
            <div className="my-input-wrapper">
              <label className="my-input-label">
                Members (Group) — {values.caseType === "NATIONAL" ? "National" : "Group"} case
              </label>
              <GroupPicker
                value={values.groupId || null}
                onChange={(groupId) => onChange("groupId", groupId)}
                disabled={disabled}
              />
              <div style={{ fontSize: 12, color: "var(--theme-text-muted)", marginTop: 4 }}>
                Case Type = {values.caseType === "NATIONAL" ? "National" : "Group"}: link or
                create a Group here instead of the single member link above — every resolved
                Group member is treated as linked to this case.
              </div>
            </div>
          </Col>
        </Row>
      )}

      <Row gutter={16}>
        <Col span={8}>
          <div className="my-input-wrapper">
            <label className="my-input-label mb-0">Correspondence With External Party</label>
            <div className="my-input-container" style={{ paddingLeft: 12 }}>
              <Checkbox
                checked={!!values.correspondenceWithExternalParty}
                onChange={(e) =>
                  onChange("correspondenceWithExternalParty", e.target.checked)
                }
                disabled={disabled}
              >
                Yes
              </Checkbox>
            </div>
          </div>
        </Col>
        <Col span={8}>
          <div className="my-input-wrapper">
            <label className="my-input-label mb-0">Membership Verified</label>
            <div className="my-input-container" style={{ paddingLeft: 12 }}>
              <Checkbox
                checked={!!values.membershipVerified}
                onChange={(e) => onChange("membershipVerified", e.target.checked)}
                disabled={disabled}
              >
                Yes
              </Checkbox>
            </div>
          </div>
        </Col>
        <Col span={8}>
          <CustomSelect
            label="Resolved By"
            name="resolvedByUserId"
            value={values.resolvedByUserId || ""}
            onChange={(e) => onChange("resolvedByUserId", e.target.value)}
            options={resolvedByOptions}
            placeholder="Select user"
            disabled={disabled}
            showSearch
            isIDs
          />
        </Col>
      </Row>

      <Row gutter={16}>
        <Col span={8}>
          <div className="my-input-wrapper">
            <label className="my-input-label mb-0">Referred to Third Party</label>
            <div className="my-input-container" style={{ paddingLeft: 12 }}>
              <Checkbox
                checked={!!values.referredToThirdParty}
                onChange={(e) => onChange("referredToThirdParty", e.target.checked)}
                disabled={disabled}
              >
                Yes
              </Checkbox>
            </div>
          </div>
        </Col>
        <Col span={8}>
          <div className="my-input-wrapper">
            <label className="my-input-label mb-0">Submission Issued to Third Party</label>
            <div className="my-input-container" style={{ paddingLeft: 12 }}>
              <Checkbox
                checked={!!values.submissionIssuedToThirdParty}
                onChange={(e) =>
                  onChange("submissionIssuedToThirdParty", e.target.checked)
                }
                disabled={disabled}
              >
                Yes
              </Checkbox>
            </div>
          </div>
        </Col>
        <Col span={8}>
          <div className="my-input-wrapper">
            <label className="my-input-label mb-0">Outcome Received From Third Party</label>
            <div className="my-input-container" style={{ paddingLeft: 12 }}>
              <Checkbox
                checked={!!values.outcomeReceivedFromThirdParty}
                onChange={(e) =>
                  onChange("outcomeReceivedFromThirdParty", e.target.checked)
                }
                disabled={disabled}
              >
                Yes
              </Checkbox>
            </div>
          </div>
        </Col>
      </Row>

      <Row gutter={16}>
        <Col span={12}>
          <MyInput
            label="WRC Case Number"
            name="wrcCaseNumber"
            value={values.wrcCaseNumber || ""}
            onChange={(e) => onChange("wrcCaseNumber", e.target.value)}
            disabled={disabled}
          />
        </Col>
      </Row>
    </div>
  );
}

export default IrFields;
