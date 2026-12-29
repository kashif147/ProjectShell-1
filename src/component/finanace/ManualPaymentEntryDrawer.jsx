import { useState, useContext, useEffect, useRef } from "react";
import { Row, Col, Typography, Button } from "antd";
import { Form } from "../../ui/form";
import { Drawer } from "../../ui/drawer";
import { message } from "../../ui/feedback";
import axios from "axios";
import { getAccountServiceBaseUrl } from "../../config/serviceUrls";
import "../../styles/CreateBatchPayment.css";
import { useTableColumns } from "../../context/TableColumnsContext ";
import { ExcelContext } from "../../context/ExcelContext";
import MyInput from "../common/MyInput";
import CustomSelect from "../common/CustomSelect";
import { paymentTypes } from "../../Data";
import MemberSearch from "../profile/MemberSearch";
import { centsToEuroText, eurosTextToCents, MAX_MANUAL_PAYMENT_CENTS } from "../../utils/moneyCents";
import { pendingEntryKey } from "../../utils/manualPaymentKey";
import { RecentManualPayments } from "../finance/RecentSubmissions";
import { confirmPossibleDuplicate, possibleDuplicateOf } from "../../utils/possibleDuplicate";

const { Text } = Typography;

// Every field, so a reset never leaves the member undefined (P1 fix, 2026-12-28: Cancel used to drop
// membershipNumber and memberName from the state).
const EMPTY_FORM = {
  memberNo: "",
  membershipNumber: "",
  memberName: "",
  arrears: "",
  current: "",
  advance: "",
  comments: "",
  totalAmount: "",
};

const ManualPaymentEntry = ({ open, onClose, batchSummryData, batchId, onSuccess }) => {
  const [form] = Form.useForm();
  const { ProfileDetails } = useTableColumns();
  const { batchTotals } = useContext(ExcelContext);

  const memberData = [
    {
      membershipNumber: "M12345",
      name: "Ali Raza",
      accountNumber: "IE29AIBK93115212345678",
      payrollNo: "PR12345",
    },
    {
      membershipNumber: "M67890",
      name: "Sara Khan",
      accountNumber: "IE64IRCE92050112345678",
      payrollNo: "PR67890",
    },
    {
      membershipNumber: "M54321",
      name: "Ahmed Noor",
      accountNumber: "IE12BOFI90001712345678",
      payrollNo: "PR54321",
    },
  ];

  const [selectedMember, setSelectedMember] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  // Option B (2026-12-29): the batch's recent payments, loaded when the drawer opens (the list mounts
  // with it) and reloaded after each submission
  const [recentRefresh, setRecentRefresh] = useState(0);
  const [lastUncertain, setLastUncertain] = useState(false);
  useEffect(() => {
    if (open && batchId) setLastUncertain(pendingEntryKey(batchId).isUncertain());
  }, [open, batchId]);

  const [loading, setLoading] = useState(false);
  // Duplicate-submission protection (P0 fix, 2026-12-28): `submitting` blocks a second click before
  // the loading state renders; the idempotency key (utils/manualPaymentKey) is kept while the last
  // submission's outcome is uncertain - also across a refresh or reopening the drawer - and replaced
  // only after a success or a definite refusal.
  const submitting = useRef(false);

  console.log('select', selectedMember);

  const handleMemberSelect = (memberData) => {
    setSelectedMember(memberData);
    setFormData((prev) => ({
      ...prev,
      memberNo: memberData.membershipNumber,
      membershipNumber: memberData.membershipNumber,
      memberName: `${memberData.personalInfo?.forename || ""} ${memberData.personalInfo?.surname || ""
        }`.trim(),
    }));
  };

  const handleInputChange = (fieldName, value) => {
    setFormData(prev => ({
      ...prev,
      [fieldName]: value
    }));

    // Auto-calculate total amount when arrears, current, or advance changes
    if (fieldName === 'arrears' || fieldName === 'current' || fieldName === 'advance') {
      calculateTotalAmount(fieldName, value);
    }
  };

  const calculateTotalAmount = (changedField, changedValue) => {
    // Exact total from whole cents when every amount is valid euro text (P0 fix); otherwise the
    // previous float total is kept for display only (Submit refuses invalid amounts).
    const exactCents = ["arrears", "current", "advance"].map((f) =>
      eurosTextToCents(changedField === f ? changedValue : formData[f]),
    );
    if (exactCents.every((c) => c != null)) {
      const totalCents = exactCents.reduce((a, c) => a + c, 0);
      setFormData((prev) => ({ ...prev, totalAmount: totalCents > 0 ? centsToEuroText(totalCents) : "" }));
      return;
    }
    const arrearsValue = parseFloat(changedField === 'arrears' ? changedValue : formData.arrears) || 0;
    const currentValue = parseFloat(changedField === 'current' ? changedValue : formData.current) || 0;
    const advanceValue = parseFloat(changedField === 'advance' ? changedValue : formData.advance) || 0;

    const total = arrearsValue + currentValue + advanceValue;

    setFormData(prev => ({
      ...prev,
      totalAmount: total > 0 ? total.toString() : ""
    }));
  };

  const handleSubmit = async () => {
    // P1 fix (2026-12-28): no request without a picked member that has a membership number, or
    // without the batch and its reference (the API refuses those too, with a less helpful message).
    const membershipNumber = String(formData.membershipNumber || "").trim();
    if (!selectedMember || !membershipNumber) {
      message.error("Pick a member with a membership number before submitting.");
      return;
    }
    const badgeReferenceNumber = String(batchSummryData?.batchRef || "").trim();
    if (!batchId || !badgeReferenceNumber) {
      message.error("This batch's reference is missing. Close the drawer and open the batch again.");
      return;
    }
    // amountCents: exact whole cents from the typed euro text; no request unless every amount
    // converts exactly and the total is above zero and at most EUR 1,000.00 (the API refuses
    // anything else too).
    const fieldCents = ["arrears", "current", "advance"].map((f) => eurosTextToCents(formData[f]));
    if (fieldCents.some((c) => c == null)) {
      message.error("Enter each amount in euros with at most two decimal places, for example 15.15.");
      return;
    }
    const amountCents = fieldCents.reduce((a, c) => a + c, 0);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
      message.error("Enter an amount greater than zero.");
      return;
    }
    if (amountCents > MAX_MANUAL_PAYMENT_CENTS) {
      message.error(`The total cannot exceed €${centsToEuroText(MAX_MANUAL_PAYMENT_CENTS)}.`);
      return;
    }
    if (submitting.current) return;
    // Option C (2026-12-29): a submission that looks identical to a payment already in the batch is
    // answered 409 POSSIBLE_DUPLICATE (nothing added); the user confirms or declines, and only an
    // explicit confirmation sends it again with confirmPossibleDuplicate.
    const duplicate = await sendEntry({ membershipNumber, badgeReferenceNumber, amountCents }, false);
    if (!duplicate) return;
    if (await confirmPossibleDuplicate(duplicate)) {
      await sendEntry({ membershipNumber, badgeReferenceNumber, amountCents }, true);
    } else {
      message.info("Nothing was added.");
    }
  };

  /** One submission; resolves the API's possibleDuplicate when it warns, else nothing. */
  const sendEntry = async ({ membershipNumber, badgeReferenceNumber, amountCents }, confirmed) => {
    if (submitting.current) return null;
    submitting.current = true;
    const entryKey = pendingEntryKey(batchId);
    let outcome = null;
    let duplicate = null;
    try {
      setLoading(true);

      const payload = {
        membershipNumber,
        memberName: String(formData.memberName || "").trim(),
        badgeReferenceNumber,
        amountCents,
        idempotencyKey: entryKey.take(),
        ...(confirmed ? { confirmPossibleDuplicate: true } : {}),
      };

      console.log("Form Submitted Payload:", payload);

      const token = localStorage.getItem("token");
      await axios.post(
        `${getAccountServiceBaseUrl()}/batch-details/add-profile/${batchId}`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      message.success("Payment added successfully");

      if (onSuccess) {
        onSuccess();
      }

      // Reset form after successful submission
      setFormData(EMPTY_FORM);
      setSelectedMember(null);

      // Close drawer
      onClose();
    } catch (error) {
      outcome = error;
      duplicate = possibleDuplicateOf(error);
      if (!duplicate) {
        console.error("Submission error:", error);
        message.error(entryKey.describeFailure(error));
      }
    } finally {
      entryKey.settle(outcome);
      submitting.current = false;
      setLoading(false);
      setLastUncertain(entryKey.isUncertain());
      setRecentRefresh((n) => n + 1);
    }
    return duplicate;
  };

  const handleClose = () => {
    // Reset form when closing (every field, member included)
    setFormData(EMPTY_FORM);
    setSelectedMember(null);
    onClose();
  };

  return (
    <Drawer
      open={open}
      onClose={handleClose}
      title="Manual Payment Entry"
      footer={
        <>
          {/* Cancel runs handleClose (resets the form), as the close button does. */}
          <Button className="butn secoundry-btn" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            className="btn primary-btn"
            onClick={handleSubmit}
            loading={loading}
            style={{ height: '36px', borderRadius: '6px' }}
          >
            Submit
          </Button>
        </>
      }
      // 880, not the mapped 640: three-column read-only member card (name / no. / payroll) would
      // narrow each field below its 720 size; no DEV batch to measure it on (2f-2).
      width={880}
      styles={{
        body: { padding: '0', backgroundColor: '#ffffff' }
      }}
    >
      <div className="p-4">
        <Form layout="vertical" form={form} className="manual-payment-form">
          {/* Member Selection */}
          <div style={{ marginBottom: '24px' }}>
            <MemberSearch
              key={open ? (selectedMember?._id || "open") : "closed"}
              fullWidth
              onSelectBehavior="callback"
              onSelectCallback={handleMemberSelect}
              onClear={() => {
                setSelectedMember(null);
                setFormData(prev => ({
                  ...prev,
                  memberNo: "",
                  membershipNumber: "",
                  memberName: ""
                }));
              }}
            />
          </div>

          {/* Member Details Card */}
          <div style={{
            backgroundColor: 'var(--theme-muted-bg)',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '20px',
            marginBottom: '24px'
          }}>
            <Row gutter={16}>
              <Col span={8}>
                <MyInput
                  label="Member Name"
                  name="memberName"
                  value={formData.memberName}
                  placeholder="Member Name"
                  disabled
                />
              </Col>
              <Col span={8}>
                <MyInput
                  label="Member No"
                  name="memberNo"
                  value={formData.membershipNumber}
                  placeholder="B00000"
                  disabled
                />
              </Col>
              <Col span={8}>
                <MyInput
                  label="Payroll No"
                  name="payrollNo"
                  placeholder="Enter payroll number"
                  value={selectedMember?.professionalDetails?.payrollNo}
                  disabled
                />
              </Col>
            </Row>
          </div>

          {/* Batch & Payment Info */}
          <Row gutter={24} style={{ marginBottom: '24px' }}>
            <Col span={12}>
              <MyInput
                label="Batch Ref No"
                name="batchRefNo"
                value={batchSummryData?.batchRef || "BATCH-000"}
                disabled
                prefix={<div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#3b82f6', marginRight: '10px' }} />}
              />
            </Col>
            <Col span={12}>
              <CustomSelect
                label="Payment Type"
                value={batchSummryData?.PaymentType || "Deduction"}
                options={[{ value: "Deduction", label: "Deduction" }]}
                disabled
              />
            </Col>
          </Row>

          <div style={{ borderBottom: '1px solid var(--theme-section-bg)', marginBottom: '24px' }} />

          {/* Amounts Section */}
          <Row gutter={24} style={{ marginBottom: '24px' }}>
            <Col span={8}>
              <MyInput
                label="Arrears (€)"
                value={formData.arrears}
                placeholder="0.00"
                onChange={(e) => handleInputChange("arrears", e.target.value)}
              />
            </Col>
            <Col span={8}>
              <MyInput
                label="Current (€)"
                value={formData.current}
                placeholder="0.00"
                onChange={(e) => handleInputChange("current", e.target.value)}
              />
            </Col>
            <Col span={8}>
              <MyInput
                label="Advance (€)"
                value={formData.advance}
                placeholder="0.00"
                onChange={(e) => handleInputChange("advance", e.target.value)}
              />
            </Col>
          </Row>

          {/* Total Amount Display Center */}
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            marginBottom: '32px'
          }}>
            <div style={{
              backgroundColor: 'var(--theme-section-bg)',
              borderRadius: '12px',
              padding: '20px 60px',
              textAlign: 'center',
              border: '1px solid #e2e8f0',
              minWidth: '320px'
            }}>
              <div style={{ fontSize: '12px', fontWeight: '800', color: '#3b82f6', letterSpacing: '1px', marginBottom: '8px' }}>TOTAL AMOUNT (€)</div>
              <div style={{ fontSize: '36px', fontWeight: '700', color: '#3b82f6' }}>{parseFloat(formData.totalAmount || 0).toFixed(2)}</div>
            </div>
          </div>

          {/* Comments */}
          <div style={{ marginBottom: '32px' }}>
            <MyInput
              label="Comments / Remarks"
              type="textarea"
              placeholder="Add any additional notes here..."
              value={formData.comments}
              onChange={(e) => handleInputChange("comments", e.target.value)}
            />
          </div>

          <div style={{ borderBottom: '1px solid var(--theme-section-bg)', marginBottom: '24px' }} />

          {/* Bottom KPIs */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '0 8px'
          }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '10px', fontWeight: '700', color: '#94a3b8', marginBottom: '4px', textTransform: 'uppercase' }}>Batch Total</div>
              <div style={{ fontSize: '18px', fontWeight: '700', color: '#0f172a' }}>€{batchSummryData?.total?.toLocaleString(undefined, { minimumFractionDigits: 2 }) || "0.00"}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '10px', fontWeight: '700', color: '#94a3b8', marginBottom: '4px', textTransform: 'uppercase' }}>Total Arrears</div>
              <div style={{ fontSize: '18px', fontWeight: '700', color: '#ef4444' }}>€{batchTotals?.arrears || "0.00"}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '10px', fontWeight: '700', color: '#94a3b8', marginBottom: '4px', textTransform: 'uppercase' }}>Total Current</div>
              <div style={{ fontSize: '18px', fontWeight: '700', color: '#10b981' }}>€{batchSummryData?.total?.toLocaleString(undefined, { minimumFractionDigits: 2 }) || "0.00"}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '10px', fontWeight: '700', color: '#94a3b8', marginBottom: '4px', textTransform: 'uppercase' }}>Total Advance</div>
              <div style={{ fontSize: '18px', fontWeight: '700', color: '#3b82f6' }}>€{batchTotals?.advance || "0.00"}</div>
            </div>
          </div>
        </Form>
        {open && batchId ? (
          <RecentManualPayments batchId={batchId} refreshKey={recentRefresh} uncertain={lastUncertain} />
        ) : null}
      </div>
    </Drawer>
  );
};

export default ManualPaymentEntry;