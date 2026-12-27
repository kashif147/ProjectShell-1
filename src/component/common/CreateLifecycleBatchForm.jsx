import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
} from "react";
import axios from "axios";
import { Row, Col, Card, Tag } from "antd";
import { Form } from "../../ui/form";
import { DatePicker } from "../../ui/date-picker";
import { Input } from "../../ui/input";
import { message } from "../../ui/feedback";
import dayjs from "dayjs";
import { useNotifications } from "../../context/NotificationContext";
import {
  notifyBatchGenerating,
  watchBatchUntilPopulated,
} from "../../utils/lifecycleBatchNotifications";
import {
  getSubscriptionServiceBaseUrl,
} from "../../config/serviceUrls";

function defaultBatchName(variant, date = dayjs()) {
  const label = variant === "cancellation" ? "Cancellations" : "Reminders";
  return `${label} - ${date.format("MMM YYYY")}`;
}

function buildLifecyclePayload({ batchName, batchDateDayjs, kind }) {
  return {
    name: batchName.trim(),
    kind,
    batchDate: batchDateDayjs.startOf("day").toISOString(),
    referencePeriod: batchDateDayjs.format("YYYY-MM"),
  };
}

const CreateLifecycleBatchForm = forwardRef(function CreateLifecycleBatchForm(
  { variant },
  ref,
) {
  const [form] = Form.useForm();
  const { setNotifications, setBadge } = useNotifications();
  const notificationCtx = useMemo(
    () => ({ setNotifications, setBadge }),
    [setNotifications, setBadge],
  );

  useEffect(() => {
    const today = dayjs();
    form.setFieldsValue({
      batchName: defaultBatchName(variant, today),
      batchDate: today,
    });
  }, [variant, form]);

  const resetForm = useCallback(() => {
    const today = dayjs();
    form.setFieldsValue({
      batchName: defaultBatchName(variant, today),
      batchDate: today,
    });
  }, [form, variant]);

  const handleBatchDateChange = useCallback(
    (date) => {
      if (!date) return;
      form.setFieldsValue({ batchName: defaultBatchName(variant, date) });
    },
    [form, variant],
  );

  const handleSubmit = useCallback(async () => {
    try {
      await form.validateFields(["batchName"]);
    } catch {
      message.error("Please enter a batch name.");
      return null;
    }

    const batchName = form.getFieldValue("batchName");
    const dateVal = form.getFieldValue("batchDate") || dayjs();
    const token = localStorage.getItem("token");
    const subscriptionUrl = getSubscriptionServiceBaseUrl();
    if (!token) {
      message.error("Missing API configuration or session.");
      return null;
    }

    try {
      let response;
      let fallbackRefNo = `LIFE-${Date.now()}`;
      if (!subscriptionUrl) {
        message.error("Missing API configuration or session.");
        return null;
      }
      const kind = variant === "cancellation" ? "CANCELLATION" : "REMINDER";
      const payload = buildLifecyclePayload({
        batchName,
        batchDateDayjs: dateVal,
        kind,
      });
      response = await axios.post(
        `${subscriptionUrl}/reminder-batches`,
        payload,
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (response.status !== 200 && response.status !== 201) {
        message.error("Failed to create batch.");
        return null;
      }

      const batchId =
        response?.data?.data?._id ??
        response?.data?.data?.id ??
        response?.data?._id ??
        response?.data?.id;
      const desc =
        response?.data?.data?.description ??
        response?.data?.data?.name ??
        response?.data?.description ??
        response?.data?.name ??
        batchName.trim();
      const refNo =
        response?.data?.data?.referenceNumber ??
        response?.data?.referenceNumber ??
        fallbackRefNo;

      message.success("Batch created successfully.");

      const createdStatus = String(
        response?.data?.data?.status ?? response?.data?.status ?? "",
      ).toLowerCase();
      if (batchId && createdStatus === "draft") {
        await axios.post(
          `${subscriptionUrl}/reminder-batches/${batchId}/build`,
          {},
          {
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
          },
        );
      }

      notifyBatchGenerating(notificationCtx, variant, {
        batchDetailId: batchId,
        description: desc,
        referenceNumber: refNo,
      });

      if (batchId) {
        watchBatchUntilPopulated({
          batchDetailId: batchId,
          variant,
          description: desc,
          referenceNumber: refNo,
          notificationCtx,
        });
      }

      return {
        _id: batchId,
        id: batchId,
        description: desc,
        referenceNumber: refNo,
      };
    } catch (error) {
      console.error("Lifecycle batch create error:", error);
      message.error(
        error?.response?.data?.message ||
          error?.message ||
          "Failed to create batch.",
      );
      return null;
    }
  }, [form, variant, notificationCtx]);

  useImperativeHandle(ref, () => ({
    submit: handleSubmit,
    reset: resetForm,
  }));

  return (
    <div style={{ padding: "8px 0" }}>
      <Card bordered={false} style={{ maxWidth: 640 }}>
        <Form
          form={form}
          layout="vertical"
          requiredMark={false}
          initialValues={{
            batchDate: dayjs(),
            batchName: defaultBatchName(variant),
          }}
        >
          <Row gutter={16}>
            <Col span={24}>
              <Form.Item
                label="Batch Name"
                name="batchName"
                rules={[{ required: true, message: "Enter batch name" }]}
              >
                <Input readOnly maxLength={200} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="Batch Date" name="batchDate">
                <DatePicker
                  style={{ width: "100%" }}
                  format="DD/MM/YYYY"
                  onChange={handleBatchDateChange}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="Batch Status">
                <div>
                  <Tag color="default">Pending</Tag>
                </div>
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Card>
    </div>
  );
});

export default CreateLifecycleBatchForm;
