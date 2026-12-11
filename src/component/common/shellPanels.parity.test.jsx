import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import axios from "axios";
import NotificationPopover from "./NotificationPopover";
import UserProfilePopover from "./UserProfilePopover";

// Behaviour contract of the top bar's notification and account panels. Written against the
// Ant Design versions and kept unchanged when they moved to the UI kit.

// jsdom has no matchMedia (Ant Design's List needed it).
if (!window.matchMedia) {
  window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
}

const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  // eslint-disable-next-line jsx-a11y/anchor-has-content
  Link: ({ to, onClick, children, ...rest }) => (
    <a href={to} onClick={(e) => { e.preventDefault(); onClick && onClick(e); }} {...rest}>{children}</a>
  ),
}));

const mockCtx = {};
jest.mock("../../context/NotificationContext", () => ({
  useNotifications: () => mockCtx,
  getNotificationServiceUrl: () => "https://gw.test/notification-service/api/",
}));
jest.mock("axios", () => ({ get: jest.fn(), post: jest.fn(), delete: jest.fn() }));

const items = [
  { _id: "n1", title: "Unread one", body: "Body one", isRead: false, createdAt: "2026-12-01T10:00:00Z", metadata: {} },
  { _id: "n2", title: "Read one", body: "Body two", isRead: true, createdAt: "2026-12-01T09:00:00Z", metadata: {} },
  {
    _id: "n3",
    title: "DD ready",
    body: "Direct debit prepared",
    isRead: false,
    metadata: { type: "DD_PREPARE_COMPLETED", runId: "run-9", runNo: "R-9", included: 3, excluded: 1 },
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  let list = items;
  Object.assign(mockCtx, {
    notifications: list,
    setNotifications: jest.fn((fn) => { list = typeof fn === "function" ? fn(list) : fn; }),
    setBadge: jest.fn(),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  });
  axios.get.mockResolvedValue({ data: { data: { notifications: items, unreadCount: 2 } } });
  axios.post.mockResolvedValue({ data: {} });
  axios.delete.mockResolvedValue({ data: {} });
  localStorage.setItem("token", "t0k");
});

describe("NotificationPopover", () => {
  it("fetches the latest 20 when opened, with the bearer token", async () => {
    render(<NotificationPopover isOpen onClose={jest.fn()} onNavigateToAll={jest.fn()} />);
    await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(1));
    expect(axios.get).toHaveBeenCalledWith(
      "https://gw.test/notification-service/api//notifications?limit=20",
      { headers: { Authorization: "Bearer t0k" } }
    );
  });

  it("does not fetch while closed", () => {
    render(<NotificationPopover isOpen={false} />);
    expect(axios.get).not.toHaveBeenCalled();
  });

  it("lists every notification with title, body and run details", async () => {
    render(<NotificationPopover isOpen={false} />);
    expect(screen.getByText("Unread one")).toBeInTheDocument();
    expect(screen.getByText("Body two")).toBeInTheDocument();
    expect(screen.getByText("DD ready")).toBeInTheDocument();
    expect(screen.getByText("R-9")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument(); // included + excluded
  });

  it("shows an empty state", () => {
    mockCtx.notifications = [];
    render(<NotificationPopover isOpen={false} />);
    expect(screen.getByText("No notifications")).toBeInTheDocument();
  });

  it("Mark all as read calls the context action", () => {
    render(<NotificationPopover isOpen={false} />);
    fireEvent.click(screen.getByText("Mark all as read"));
    expect(mockCtx.markAllAsRead).toHaveBeenCalledTimes(1);
  });

  it("Clear notifications deletes on the server, empties the list and refetches", async () => {
    render(<NotificationPopover isOpen={false} />);
    await act(async () => {
      fireEvent.click(screen.getByText("Clear notifications"));
    });
    expect(axios.delete).toHaveBeenCalledWith(
      "https://gw.test/notification-service/api/firebase/notifications",
      { headers: { Authorization: "Bearer t0k" } }
    );
    expect(mockCtx.setNotifications).toHaveBeenCalledWith([]);
    expect(mockCtx.setBadge).toHaveBeenCalledWith(0);
    await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(1));
  });

  it("clicking an unread row marks it read on the server", async () => {
    render(<NotificationPopover isOpen={false} />);
    await act(async () => {
      fireEvent.click(screen.getByText("Unread one"));
    });
    expect(axios.post).toHaveBeenCalledWith(
      "https://gw.test/notification-service/api/firebase/notifications/mark-read",
      { notificationIds: ["n1"] },
      { headers: { Authorization: "Bearer t0k", "Content-Type": "application/json" } }
    );
    expect(mockCtx.markAsRead).toHaveBeenCalledWith("n1");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("clicking a read row does not call the server", async () => {
    render(<NotificationPopover isOpen={false} />);
    await act(async () => {
      fireEvent.click(screen.getByText("Read one"));
    });
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("a direct debit row opens its batch and closes the panel", async () => {
    const onClose = jest.fn();
    render(<NotificationPopover isOpen={false} onClose={onClose} />);
    await act(async () => {
      fireEvent.click(screen.getByText("DD ready"));
    });
    expect(onClose).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith("/DirectDebitBatchDetails", {
      state: { runId: "run-9", search: "Direct Debit Batch Details" },
    });
  });

  it("View all notifications calls onNavigateToAll", () => {
    const onNavigateToAll = jest.fn();
    render(<NotificationPopover isOpen={false} onNavigateToAll={onNavigateToAll} />);
    fireEvent.click(screen.getByText("View all notifications"));
    expect(onNavigateToAll).toHaveBeenCalledTimes(1);
  });
});

describe("UserProfilePopover", () => {
  beforeEach(() => {
    localStorage.setItem("userData", JSON.stringify({ name: "Dana Doyle", email: "dana@example.org", roles: [{ name: "Branch Officer" }] }));
  });
  afterEach(() => localStorage.clear());

  it("shows the signed-in user's name, email and role", () => {
    render(<UserProfilePopover onLogout={jest.fn()} onClose={jest.fn()} />);
    expect(screen.getByText("Dana Doyle")).toBeInTheDocument();
    expect(screen.getByText("dana@example.org")).toBeInTheDocument();
    expect(screen.getByText("Branch Officer")).toBeInTheDocument();
  });

  it("My Profile and Settings link to /Settings and close the panel", () => {
    const onClose = jest.fn();
    render(<UserProfilePopover onLogout={jest.fn()} onClose={onClose} />);
    const profile = screen.getByText("My Profile").closest("a");
    const settings = screen.getByText("Settings").closest("a");
    expect(profile).toHaveAttribute("href", "/Settings");
    expect(settings).toHaveAttribute("href", "/Settings");
    fireEvent.click(profile);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Sign Out calls onLogout then closes", () => {
    const onLogout = jest.fn();
    const onClose = jest.fn();
    render(<UserProfilePopover onLogout={onLogout} onClose={onClose} />);
    fireEvent.click(screen.getByText("Sign Out"));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
