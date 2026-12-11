// MyAlert.js
import { notification } from "../../ui/feedback";

const MyAlert = (type, message, description) => {
  // Ensure `type` is valid: success, error, info, warning
  if (!["success", "error", "info", "warning"].includes(type)) {
    console.warn(`⚠️ Invalid notification type: ${type}`);
    return;
  }

  notification[type]({
    message,
    description,
    placement: "topRight",
  });
};

export default MyAlert;
