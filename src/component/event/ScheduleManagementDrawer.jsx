import React from 'react';
import dayjs from 'dayjs';
import {
  Button,
  Row,
  Col,
} from "antd";
import { TimePicker } from "../../ui/time-picker";
import { Input } from "../../ui/input";
import { Checkbox } from '../../ui/checkbox';
import { Switch } from '../../ui/switch';
import { dialog } from "../../ui/dialogs";
import { EnvironmentOutlined, PlusOutlined, DeleteOutlined, LinkOutlined } from '@ant-design/icons';
import MyDrawer from '../common/MyDrawer';
import MyDatePicker1 from '../common/MyDatePicker1';
import '../../styles/ScheduleManagementDrawer.css';

const ScheduleManagementDrawer = ({
    open,
    onClose,
    scheduleData,
    onDayChange,
    onSessionTimeChange,
    onSave,
    onAddDay,
    onRemoveDay,
    onAddSessionToDay,
    onRemoveSession,
    allowAddDay = false,
    multipleDayEvent = false,
    onMultipleDayEventChange,
    multipleDayEventDisabled = false,
}) => {
    const getDisabledEndTime = (startTime) => {
        if (!startTime) return {};
        const start = dayjs(startTime);
        const startHour = start.hour();
        const startMinute = start.minute();
        return {
            disabledHours: () => Array.from({ length: startHour }, (_, i) => i),
            disabledMinutes: (selectedHour) =>
                selectedHour === startHour
                    ? Array.from({ length: startMinute + 1 }, (_, i) => i)
                    : [],
        };
    };

    const handleMultipleDayEventCheckboxChange = (e) => {
        const checked = e.target.checked;
        if (!checked && (scheduleData?.length || 0) > 1) {
            dialog.confirm({
                title: 'Remove additional days?',
                content: 'Days other than Day 1 will be removed. Are you sure?',
                okText: 'Yes, remove',
                okType: 'danger',
                cancelText: 'No',
                onOk: () => onMultipleDayEventChange?.(false),
            });
            return;
        }
        onMultipleDayEventChange?.(checked);
    };

    const headerActions = (
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            {allowAddDay && (
                <Button
                    icon={<PlusOutlined />}
                    onClick={onAddDay}
                    style={{ borderRadius: '6px' }}
                    title="Add New Day"
                />
            )}
            <Button
                type="primary"
                onClick={onSave}
                style={{ width: '100px', backgroundColor: 'var(--app-brand-primary)', borderColor: 'var(--app-brand-primary)' }}
            >
                Done
            </Button>
        </div>
    );

    return (
        <MyDrawer
            title="Schedule Management"
            open={open}
            onClose={onClose}
            width={600}
            extra={headerActions}
            rootClassName="hide-scroll-webkit"
        >
            <div className="schedule-management-container hide-scroll-webkit">
                <div className="card-row" style={{ marginBottom: '16px' }}>
                    <Checkbox
                        checked={multipleDayEvent}
                        onChange={handleMultipleDayEventCheckboxChange}
                        disabled={multipleDayEventDisabled}
                    >
                        Multiple Day Event
                    </Checkbox>
                </div>

                {scheduleData.map((day) => (
                    <div key={day.id} className="day-card">
                        <div className="day-card-header">
                            <h4 className="day-title">{day.day}</h4>
                            <div className="status-toggle-container">
                                <span className={`status-label ${!day.isOnline ? 'active' : 'inactive'}`}>
                                    In-person
                                </span>
                                <Switch
                                    size="small"
                                    checked={day.isOnline}
                                    onChange={(checked) => onDayChange(day.id, 'isOnline', checked)}
                                />
                                <span className={`status-label ${day.isOnline ? 'active' : 'inactive'}`}>
                                    Online
                                </span>
                                {scheduleData.length > 1 && (
                                    <DeleteOutlined
                                        className="delete-icon"
                                        onClick={() => onRemoveDay(day.id)}
                                        style={{ marginLeft: '8px', cursor: 'pointer', color: '#bfbfbf' }}
                                    />
                                )}
                            </div>
                        </div>

                        <div className="card-row">
                            <MyDatePicker1
                                label="Date"
                                value={day.date}
                                onChange={(date) => onDayChange(day.id, 'date', date)}
                                format="DD/MM/YYYY"
                                isMarginBtm={false}
                            />
                        </div>

                        {(day.sessions || []).map((session, sessionIndex) => (
                            <Row gutter={16} key={session.id} className="card-row session-row">
                                <Col span={10}>
                                    <div>
                                        <label className="time-picker-label">Start Time</label>
                                        <TimePicker
                                            value={session.startTime}
                                            onChange={(time) => onSessionTimeChange(day.id, session.id, 'startTime', time)}
                                            format="HH:mm"
                                            minuteStep={15}
                                            style={{ width: '100%' }}
                                            placeholder="00:00"
                                        />
                                    </div>
                                </Col>
                                <Col span={10}>
                                    <div>
                                        <label className="time-picker-label">End Time</label>
                                        <TimePicker
                                            value={session.endTime}
                                            onChange={(time) => onSessionTimeChange(day.id, session.id, 'endTime', time)}
                                            format="HH:mm"
                                            minuteStep={15}
                                            style={{ width: '100%' }}
                                            placeholder="00:00"
                                            disabledTime={() => getDisabledEndTime(session.startTime)}
                                            defaultOpenValue={session.startTime ? dayjs(session.startTime) : undefined}
                                        />
                                    </div>
                                </Col>
                                <Col span={4} style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: '4px' }}>
                                    {(day.sessions?.length ?? 0) > 1 && (
                                        <DeleteOutlined
                                            className="delete-icon"
                                            onClick={() => onRemoveSession(day.id, session.id)}
                                            style={{ cursor: 'pointer', color: '#bfbfbf', fontSize: '16px' }}
                                            title="Remove session"
                                        />
                                    )}
                                </Col>
                            </Row>
                        ))}

                        <div className="card-row">
                            <Button
                                type="dashed"
                                icon={<PlusOutlined />}
                                onClick={() => onAddSessionToDay(day.id)}
                                style={{ width: '100%' }}
                            >
                                Add session (same day)
                            </Button>
                        </div>

                        {day.isOnline ? (
                            <div className="location-input-container">
                                <label className="location-label">Meeting Link</label>
                                <Input
                                    prefix={<LinkOutlined style={{ color: '#bfbfbf' }} />}
                                    value={day.zoomLink}
                                    onChange={(e) => onDayChange(day.id, 'zoomLink', e.target.value)}
                                    placeholder="Enter Zoom, Teams or Google Meet link"
                                />
                                {/\bteams\.microsoft\.com\b/i.test(day.zoomLink || '') && (
                                    <div style={{ marginTop: 8 }}>
                                        <label className="location-label">Meeting Organizer Email</label>
                                        <Input
                                            value={day.organizerUpn}
                                            onChange={(e) => onDayChange(day.id, 'organizerUpn', e.target.value)}
                                            placeholder="organizer@yourtenant.onmicrosoft.com"
                                        />
                                        <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>
                                            Required for automatic Teams attendance tracking - the email of
                                            whoever scheduled/organized this Teams meeting.
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="location-input-container">
                                <label className="location-label">Location</label>
                                <Input
                                    prefix={<EnvironmentOutlined style={{ color: '#bfbfbf' }} />}
                                    value={day.location}
                                    onChange={(e) => onDayChange(day.id, 'location', e.target.value)}
                                    placeholder="Enter physical address or venue"
                                />
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </MyDrawer>
    );
};

export default ScheduleManagementDrawer;
