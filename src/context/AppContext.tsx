import React, { createContext, useContext, useCallback, useState, useEffect, useMemo } from 'react';
import { isAlertOpen, isJobClosed, JOB_STATUS } from '../lib/labels';
import { sameProblem } from '../lib/leaks';
import {
  Building,
  MeterReading,
  AnomalyAlert,
  Inspection,
  AppSettings,
  NavigationPage,
  InspectionStatus,
  InspectionFindings,
  RepairRecord,
  UserRole,
  UserProfile,
  ResidentReport,
  RegisteredResident,
  ThemeMode,
  SensorReading,
} from '../types';
import { generateDemoDataset, DEFAULT_SETTINGS } from '../services/demoData';
import { runAnomalyDetection, detectSensorWetAlerts } from '../services/anomalyDetection';
import {
  fetchRecentSensorReadings,
  subscribeToSensorReadings,
  SensorSubscriptionStatus,
} from '../services/sensorReadings';
import { calculateBuildingPriorityScore } from '../services/priorityScorer';
import { pageFromPath } from '../lib/pages';
import { verifyRepairOutcome } from '../services/verificationEngine';
import {
  isSupabaseConfigured,
  getSupabaseConfig,
  saveSupabaseConfig,
  signInWithSupabase,
  signUpWithSupabase,
  signOutSupabase,
  onSupabaseAuthStateChange,
} from '../services/supabase';

export const DEMO_USERS: Record<UserRole, UserProfile> = {
  admin: {
    name: 'Eng. Faizul Rahman',
    email: 'faizul@um.edu.my',
    role: 'admin',
    roleTitle: 'Facility Admin',
    avatarInitials: 'FR',
  },
  technician: {
    name: 'Ahmad Faiz',
    email: 'ahmad.faiz@um.edu.my',
    role: 'technician',
    roleTitle: 'Repair Worker',
    avatarInitials: 'AF',
  },
  resident: {
    name: 'Nur Aisyah',
    email: 'aisyah@siswa.um.edu.my',
    role: 'resident',
    roleTitle: 'Resident',
    avatarInitials: 'NA',
    assignedBuildingId: 'BLD-102',
  },
};

export const GUEST_USERS: Record<UserRole, UserProfile> = {
  admin: {
    name: 'Guest Facility Admin',
    email: 'guest.admin@aquasentinel.local',
    role: 'admin',
    roleTitle: 'Facility Admin (Guest)',
    avatarInitials: 'GA',
    isGuest: true,
  },
  technician: {
    name: 'Guest Repair Worker',
    email: 'guest.tech@aquasentinel.local',
    role: 'technician',
    roleTitle: 'Repair Worker (Guest)',
    avatarInitials: 'GT',
    isGuest: true,
  },
  resident: {
    name: 'Guest Resident',
    email: 'guest.resident@aquasentinel.local',
    role: 'resident',
    roleTitle: 'Resident (Guest)',
    avatarInitials: 'GR',
    assignedBuildingId: 'BLD-102',
    isGuest: true,
  },
};

const INITIAL_REGISTERED_RESIDENTS: RegisteredResident[] = [
  {
    id: 'RES-001',
    name: 'Nur Aisyah',
    email: 'aisyah@siswa.um.edu.my',
    matricNo: 'U2102845',
    buildingId: 'BLD-102',
    roomNumber: 'Block C, Room 302',
    phone: '+60 12-345 6789',
    registeredAt: '2026-09-01T08:00:00+08:00',
  },
  {
    id: 'RES-002',
    name: 'Kevin Lim',
    email: 'kevin.lim@siswa.um.edu.my',
    matricNo: 'U2001923',
    buildingId: 'BLD-101',
    roomNumber: 'Block A, Room 105',
    phone: '+60 17-890 1234',
    registeredAt: '2026-09-03T10:30:00+08:00',
  },
  {
    id: 'RES-003',
    name: 'Farah Nadia',
    email: 'farah.nadia@siswa.um.edu.my',
    matricNo: 'U2203112',
    buildingId: 'BLD-102',
    roomNumber: 'Block C, Room 204',
    phone: '+60 19-456 7890',
    registeredAt: '2026-09-05T14:15:00+08:00',
  },
];

const INITIAL_RESIDENT_REPORTS: ResidentReport[] = [
  {
    id: 'RR-2026-001',
    buildingId: 'BLD-102',
    buildingName: 'Kolej Kediaman 5 (Block C)',
    floor: 3,
    location: 'Washroom, second cubicle',
    issueType: 'Running Toilet Cistern',
    description: 'Water keeps trickling into the bowl and it hisses all night.',
    reportedAt: '2026-10-11T20:30:00+08:00',
    status: 'Assigned',
    reporterName: 'Nur Aisyah',
    urgency: 'High',
  },
  {
    id: 'RR-2026-002',
    buildingId: 'BLD-103',
    buildingName: 'Faculty of Engineering (Block E Labs)',
    floor: 3,
    location: 'Civil lab washroom',
    issueType: 'Running Toilet Cistern',
    description: 'Several toilets keep running after a flush.',
    reportedAt: '2026-10-09T09:15:00+08:00',
    status: 'Resolved',
    reporterName: 'Kevin Lim (Student)',
    urgency: 'Medium',
  },
  {
    id: 'RR-2026-003',
    buildingId: 'BLD-106',
    buildingName: 'Biotech Research Annex & Cleanroom',
    floor: 2,
    location: 'Cleanroom sink',
    issueType: 'Dripping Sink Tap',
    description: 'The cold tap drips even when it is closed tight.',
    reportedAt: '2026-10-12T14:20:00+08:00',
    status: 'Reported',
    reporterName: 'Farah Nadia',
    urgency: 'Low',
  },
];

interface AppContextType {
  buildings: Building[];
  readings: MeterReading[];
  alerts: AnomalyAlert[];
  /** ESP water-sensor readings, oldest first: the last 24 h from Supabase, plus localReadings. */
  sensorReadings: SensorReading[];
  /** Readings that never went through Supabase: a board on USB, or the guided demo. */
  localReadings: SensorReading[];
  addLocalReading: (reading: Omit<SensorReading, 'id' | 'timestamp'>) => void;
  /** Drops a device's local readings, with its open alerts and the unfinished jobs they led to. */
  forgetLocalDevice: (deviceId: string) => void;
  /** 'closed' when there is no signed-in Supabase session. */
  sensorFeedStatus: SensorSubscriptionStatus;
  inspections: Inspection[];
  settings: AppSettings;
  currentPage: NavigationPage;
  setCurrentPage: (page: NavigationPage) => void;
  selectedBuildingId: string | null;
  setSelectedBuildingId: (id: string | null) => void;
  selectedAlertId: string | null;
  setSelectedAlertId: (id: string | null) => void;
  selectedInspectionId: string | null;
  setSelectedInspectionId: (id: string | null) => void;
  dateFilter: 'today' | '7d' | '30d' | 'all';
  setDateFilter: (filter: 'today' | '7d' | '30d' | 'all') => void;
  isDemoMode: boolean;
  resolveAlert: (alertId: string, notes: string) => void;
  markAlertFalsePositive: (alertId: string, reason: string) => void;
  createInspection: (data: {
    buildingId: string;
    alertId?: string;
    assignedInspector: string;
    dueDate: string;
    urgencyReason?: string;
    recommendedAction?: string;
  }) => Inspection;
  updateInspectionStatus: (id: string, status: InspectionStatus, note?: string) => void;
  recordInspectionFindings: (id: string, findings: InspectionFindings) => void;
  recordRepair: (id: string, repair: RepairRecord) => void;
  verifyInspectionRepair: (id: string) => void;
  addBuilding: (building: Building) => void;
  updateBuilding: (building: Building) => void;
  importReadings: (newReadings: MeterReading[]) => { importedCount: number; duplicateCount: number };
  updateSettings: (newSettings: Partial<AppSettings>) => void;
  rerunDetection: (using?: AppSettings) => void;
  resetToDemoData: () => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;

  // Authentication & Role Management
  currentUser: UserProfile;
  isAuthenticated: boolean;
  login: (role: UserRole, customProfile?: Partial<UserProfile>) => void;
  loginAsGuest: (role: UserRole) => void;
  logout: () => void;
  switchRole: (role: UserRole) => void;

  // Supabase Auth & Configuration
  supabaseConfigured: boolean;
  supabaseUrl: string;
  setSupabaseCredentials: (url: string, key: string) => void;
  signInWithSupabaseAuth: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signUpWithSupabaseAuth: (
    email: string,
    password: string,
    role: UserRole,
    fullName: string,
    assignedBuildingId?: string
  ) => Promise<{ success: boolean; error?: string; confirmationRequired?: boolean }>;

  // Resident Management
  registeredResidents: RegisteredResident[];
  addResident: (resident: Omit<RegisteredResident, 'id' | 'registeredAt'>) => RegisteredResident;
  selectResident: (residentId: string) => void;

  // Resident Reports
  residentReports: ResidentReport[];
  submitResidentReport: (report: Omit<ResidentReport, 'id' | 'reportedAt' | 'status'>) => void;
  updateResidentReportStatus: (id: string, status: ResidentReport['status']) => void;

  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
}

const STORAGE_KEYS = {
  SETTINGS: 'aqua_sentinel_settings_v4',
  BUILDINGS: 'aqua_sentinel_buildings_v4',
  READINGS: 'aqua_sentinel_readings_v4',
  ALERTS: 'aqua_sentinel_alerts_v5',
  INSPECTIONS: 'aqua_sentinel_inspections_v5',
  USER_SESSION: 'aqua_sentinel_user_session_v4',
  RESIDENT_REPORTS: 'aqua_sentinel_resident_reports_v5',
  REGISTERED_RESIDENTS: 'aqua_sentinel_registered_residents_v4',
};

const THEME_KEY = 'aqua_sentinel_theme';

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPage, setCurrentPage] = useState<NavigationPage>(() => {
    const linked = pageFromPath(window.location.pathname);
    if (linked) return linked;
    try {
      const role = JSON.parse(localStorage.getItem(STORAGE_KEYS.USER_SESSION) || 'null')?.role;
      if (role === 'resident') return 'resident_portal';
      if (role === 'technician') return 'alerts';
    } catch (e) {}
    return 'sensors';
  });
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [selectedInspectionId, setSelectedInspectionId] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<'today' | '7d' | '30d' | 'all'>('7d');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Authentication state
  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.USER_SESSION);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return DEMO_USERS.admin;
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.USER_SESSION);
    return !!saved;
  });

  const [residentReports, setResidentReports] = useState<ResidentReport[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.RESIDENT_REPORTS);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return INITIAL_RESIDENT_REPORTS;
  });

  const [registeredResidents, setRegisteredResidents] = useState<RegisteredResident[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.REGISTERED_RESIDENTS);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return INITIAL_REGISTERED_RESIDENTS;
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // index.html applies the same choice before the first paint, so keep the two in step.
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'dark' || saved === 'auto' ? saved : 'light';
  });

  useEffect(() => {
    localStorage.setItem(THEME_KEY, themeMode);
    const device = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => document.documentElement.classList.toggle('dark', themeMode === 'dark' || (themeMode === 'auto' && device.matches));
    apply();
    device.addEventListener('change', apply);
    return () => device.removeEventListener('change', apply);
  }, [themeMode]);

  // Supabase Configuration State
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean>(() => isSupabaseConfigured());
  const [supabaseUrl, setSupabaseUrl] = useState<string>(() => getSupabaseConfig().url);
  const [hasSupabaseSession, setHasSupabaseSession] = useState<boolean>(false);

  // Listen to Supabase auth changes
  useEffect(() => {
    const unsubscribe = onSupabaseAuthStateChange((_event, session, profile) => {
      setHasSupabaseSession(Boolean(session));
      if (session && profile) {
        setCurrentUser(profile);
        setIsAuthenticated(true);
        localStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify(profile));
      }
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const setSupabaseCredentials = (url: string, key: string) => {
    saveSupabaseConfig(url, key);
    const configured = isSupabaseConfigured();
    setSupabaseConfigured(configured);
    setSupabaseUrl(url);
    showToast(configured ? 'Supabase connected' : 'Supabase settings saved');
  };

  const signInWithSupabaseAuth = async (email: string, password: string) => {
    const res = await signInWithSupabase(email, password);
    if (res.error) {
      return { success: false, error: res.error };
    }
    if (res.user) {
      setCurrentUser(res.user);
      setIsAuthenticated(true);
      localStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify(res.user));

      if (res.user.role === 'resident') {
        setCurrentPage('resident_portal');
      } else if (res.user.role === 'technician') {
        setCurrentPage('alerts');
      } else {
        setCurrentPage('sensors');
      }

      showToast(`Signed in as ${res.user.name} (${res.user.roleTitle})`);
      return { success: true };
    }
    return { success: false, error: 'Sign in failed.' };
  };

  const signUpWithSupabaseAuth = async (
    email: string,
    password: string,
    role: UserRole,
    fullName: string,
    assignedBuildingId?: string
  ) => {
    const res = await signUpWithSupabase(email, password, role, fullName, assignedBuildingId);
    if (res.error) {
      return { success: false, error: res.error };
    }
    if (res.emailConfirmationRequired) {
      showToast('Check your email to confirm the account');
      return { success: true, confirmationRequired: true };
    }
    if (res.user) {
      setCurrentUser(res.user);
      setIsAuthenticated(true);
      localStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify(res.user));

      if (res.user.role === 'resident') {
        setCurrentPage('resident_portal');
      } else if (res.user.role === 'technician') {
        setCurrentPage('alerts');
      } else {
        setCurrentPage('sensors');
      }

      showToast(`Account created and signed in as ${res.user.name}`);
      return { success: true };
    }
    return { success: false, error: 'Registration failed.' };
  };

  // Auth methods
  const login = (role: UserRole, customProfile?: Partial<UserProfile>) => {
    const base = DEMO_USERS[role];
    const user: UserProfile = { ...base, ...customProfile, isGuest: false };
    setCurrentUser(user);
    setIsAuthenticated(true);
    localStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify(user));

    if (role === 'resident') {
      setCurrentPage('resident_portal');
    } else if (role === 'technician') {
      setCurrentPage('alerts');
    } else {
      setCurrentPage('sensors');
    }

    showToast(`Signed in as ${user.name} (${user.roleTitle})`);
  };

  const loginAsGuest = (role: UserRole) => {
    const user = GUEST_USERS[role];
    setCurrentUser(user);
    setIsAuthenticated(true);
    localStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify(user));

    if (role === 'resident') {
      setCurrentPage('resident_portal');
    } else if (role === 'technician') {
      setCurrentPage('alerts');
    } else {
      setCurrentPage('sensors');
    }

    showToast(`Continuing as Guest (${user.roleTitle})`);
  };

  const logout = async () => {
    try {
      await signOutSupabase();
    } catch (e) {}
    setHasSupabaseSession(false);
    setIsAuthenticated(false);
    localStorage.removeItem(STORAGE_KEYS.USER_SESSION);
    showToast('Signed out');
  };

  const switchRole = (newRole: UserRole) => {
    const user = currentUser.isGuest ? GUEST_USERS[newRole] : DEMO_USERS[newRole];
    setCurrentUser(user);
    localStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify(user));

    if (newRole === 'resident') {
      setCurrentPage('resident_portal');
    } else if (newRole === 'technician') {
      setCurrentPage('alerts');
    } else {
      setCurrentPage('sensors');
    }

    showToast(`Viewing as ${user.roleTitle}`);
  };

  // Initial state setup from demo data or localStorage
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return DEFAULT_SETTINGS;
  });

  const [buildings, setBuildings] = useState<Building[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.BUILDINGS);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return generateDemoDataset().buildings;
  });

  const [readings, setReadings] = useState<MeterReading[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.READINGS);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return generateDemoDataset().readings;
  });

  const [alerts, setAlerts] = useState<AnomalyAlert[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.ALERTS);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return generateDemoDataset().initialAlerts;
  });

  const [inspections, setInspections] = useState<Inspection[]>(() => {
    const demoInits = generateDemoDataset().initialInspections;
    const saved = localStorage.getItem(STORAGE_KEYS.INSPECTIONS);
    if (saved) {
      try {
        const parsed: Inspection[] = JSON.parse(saved);
        const missing = demoInits.filter((init) => !parsed.some((p) => p.id === init.id));
        if (missing.length > 0) {
          const merged = [...parsed, ...missing];
          localStorage.setItem(STORAGE_KEYS.INSPECTIONS, JSON.stringify(merged));
          return merged;
        }
        return parsed;
      } catch (e) {}
    }
    return demoInits;
  });

  // ---------------------------------------------------------------------------
  // Live ESP sensor feed (Supabase sensor_readings + realtime)
  // ---------------------------------------------------------------------------
  const MAX_SENSOR_READINGS = 10000;
  const [cloudReadings, setCloudReadings] = useState<SensorReading[]>([]);
  const [localReadings, setLocalReadings] = useState<SensorReading[]>([]);
  const sensorReadings = useMemo(
    () => [...cloudReadings, ...localReadings].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)),
    [cloudReadings, localReadings],
  );
  const addLocalReading = useCallback((reading: Omit<SensorReading, 'id' | 'timestamp'>) => {
    setLocalReadings((prev) => [...prev.slice(-999), { ...reading, id: `local-${Date.now()}-${prev.length}`, timestamp: new Date().toISOString() }]);
  }, []);
  const forgetLocalDevice = (deviceId: string) => {
    const open = alerts.filter((a) => a.deviceId === deviceId && isAlertOpen(a));
    const isTheirs = (job: Inspection) => !isJobClosed(job) && open.some((a) => a.id === job.alertId || a.inspectionId === job.id);
    setLocalReadings((prev) => prev.filter((r) => r.deviceId !== deviceId));
    setAlerts((prev) => prev.filter((a) => !open.some((o) => o.id === a.id)));
    setInspections((prev) => prev.filter((job) => !isTheirs(job)));
  };
  const [sensorFeedStatus, setSensorFeedStatus] = useState<SensorSubscriptionStatus>('closed');

  useEffect(() => {
    if (!supabaseConfigured || !hasSupabaseSession) {
      setCloudReadings([]);
      setSensorFeedStatus('closed');
      return;
    }

    let cancelled = false;
    const mergeReadings = (incoming: SensorReading[]) => {
      setCloudReadings((prev) => {
        const byId = new Map(prev.map((r) => [r.id, r]));
        incoming.forEach((r) => byId.set(r.id, r));
        return Array.from(byId.values())
          .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
          .slice(-MAX_SENSOR_READINGS);
      });
    };

    // Subscribe first so nothing inserted during the initial fetch is missed.
    const unsubscribe = subscribeToSensorReadings((r) => mergeReadings([r]), {
      onStatus: (status, err) => {
        if (cancelled) return;
        setSensorFeedStatus(status);
        if (status === 'error') console.warn('Sensor feed error:', err);
      },
    });

    fetchRecentSensorReadings({ sinceHours: 24 }).then(({ readings: initial, error }) => {
      if (cancelled) return;
      if (error) console.warn('Could not load sensor readings:', error);
      else mergeReadings(initial);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [supabaseConfigured, hasSupabaseSession]);

  // Raise / update "Sensor Detected Water" alerts whenever the feed changes.
  useEffect(() => {
    if (sensorReadings.length === 0) return;

    const names: Record<string, string> = {};
    buildings.forEach((b) => {
      names[b.id] = b.name;
    });

    // `alerts` is current for the render in which sensorReadings changed.
    const fresh = detectSensorWetAlerts(sensorReadings, names, alerts);
    const prevIds = new Set(alerts.map((a) => a.id));
    const newWetAlerts = fresh.filter((a) => !prevIds.has(a.id));
    const freshById = new Map(fresh.map((a) => [a.id, a]));
    const changed = alerts.some((a) => {
      const f = freshById.get(a.id);
      return f && (f.durationHours !== a.durationHours || f.explanation !== a.explanation);
    });
    if (newWetAlerts.length === 0 && !changed) return;

    const nextAlerts = [...newWetAlerts, ...alerts.map((a) => freshById.get(a.id) || a)].sort(
      (a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime()
    );
    setAlerts(nextAlerts);

    if (newWetAlerts.length > 0) {
      setBuildings((prev) =>
        prev.map((b) => {
          if (!newWetAlerts.some((a) => a.buildingId === b.id)) return b;
          const scoreRes = calculateBuildingPriorityScore(b, nextAlerts, settings);
          const bAlerts = nextAlerts.filter((a) => a.buildingId === b.id && a.status !== 'Resolved');
          return {
            ...b,
            anomalyStatus: 'Suspected Leak',
            openAlertsCount: bAlerts.length,
            priorityScore: scoreRes.score,
          };
        })
      );
      const first = newWetAlerts[0];
      showToast(
        `Water detected in ${first.buildingName}` +
          (newWetAlerts.length > 1 ? ` (+${newWetAlerts.length - 1} more)` : '')
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sensorReadings]);

  // Save to localStorage on state changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch (e) {}
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.BUILDINGS, JSON.stringify(buildings));
    } catch (e) {}
  }, [buildings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ALERTS, JSON.stringify(alerts));
    } catch (e) {}
  }, [alerts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.INSPECTIONS, JSON.stringify(inspections));
    } catch (e) {}
  }, [inspections]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.RESIDENT_REPORTS, JSON.stringify(residentReports));
    } catch (e) {}
  }, [residentReports]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.REGISTERED_RESIDENTS, JSON.stringify(registeredResidents));
    } catch (e) {}
  }, [registeredResidents]);

  // Alert Actions
  const resolveAlert = (alertId: string, notes: string) => {
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? {
              ...a,
              status: 'Resolved',
              resolvedAt: new Date().toISOString(),
              resolutionNotes: notes,
            }
          : a
      )
    );
    showToast(`Alert closed as fixed`);
  };

  const markAlertFalsePositive = (alertId: string, reason: string) => {
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? {
              ...a,
              status: 'False Positive',
              falsePositiveReason: reason,
              resolvedAt: new Date().toISOString(),
            }
          : a
      )
    );
    showToast(`Marked as a false alarm`);
  };

  // Inspection Actions
  const createInspection = (data: {
    buildingId: string;
    alertId?: string;
    assignedInspector: string;
    dueDate: string;
    urgencyReason?: string;
    recommendedAction?: string;
  }): Inspection => {
    const building = buildings.find((b) => b.id === data.buildingId);
    const buildingName = building?.name || data.buildingId;
    const alert = data.alertId ? alerts.find((a) => a.id === data.alertId) : undefined;

    const scoreResult = building
      ? calculateBuildingPriorityScore(building, alerts, settings)
      : {
          score: 75,
          tier: 'High' as const,
          breakdown: {
            excessScore: 70,
            persistenceScore: 70,
            severityScore: 80,
            evidenceScore: 80,
            excessWeight: 0.35,
            persistenceWeight: 0.25,
            severityWeight: 0.2,
            evidenceWeight: 0.2,
            totalScore: 75,
            explanation: 'Manual inspection dispatch',
          },
          urgencyReason: data.urgencyReason || 'Inspection requested by facility operator.',
          recommendedAction: data.recommendedAction || 'Execute on-site piping inspection.',
        };

    const lastNumber = Math.max(0, ...inspections.map((i) => Number(i.id.match(/\d+$/)?.[0]) || 0));
    const newId = `INS-2026-${String(lastNumber + 1).padStart(3, '0')}`;
    const newInspection: Inspection = {
      id: newId,
      alertId: data.alertId,
      buildingId: data.buildingId,
      buildingName,
      priorityScore: scoreResult.score,
      priorityTier: scoreResult.tier,
      status: 'Assigned',
      assignedInspector: data.assignedInspector || 'On-Call Technician',
      createdAt: new Date().toISOString(),
      dueDate: data.dueDate,
      urgencyReason: data.urgencyReason || scoreResult.urgencyReason,
      recommendedAction: data.recommendedAction || scoreResult.recommendedAction,
      estimatedExcessLitresDay: alert ? alert.estimatedExcessLitres * 24 : 0,
      timeSinceAnomaly: 'Active',
      scoreBreakdown: scoreResult.breakdown,
      timeline: [
        {
          id: `TL-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: currentUser.name,
          action: `Inspection created and assigned to ${data.assignedInspector || 'Technician'}.`,
        },
      ],
    };

    setInspections((prev) => [newInspection, ...prev]);

    if (data.alertId) {
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === data.alertId
            ? { ...a, status: 'Inspection Created', inspectionId: newId }
            : a
        )
      );
    }

    setBuildings((prev) =>
      prev.map((b) =>
        b.id === data.buildingId
          ? { ...b, inspectionStatus: 'Assigned', anomalyStatus: 'Under Inspection' }
          : b
      )
    );

    showToast(`Plumber sent to ${buildingName}`);
    return newInspection;
  };

  const updateInspectionStatus = (id: string, status: InspectionStatus, note?: string) => {
    setInspections((prev) =>
      prev.map((ins) => {
        if (ins.id === id) {
          const newTimeline = [
            ...ins.timeline,
            {
              id: `TL-${Date.now()}`,
              timestamp: new Date().toISOString(),
              actor: currentUser.name,
              action: note ?? JOB_STATUS[status].label,
            },
          ];
          return {
            ...ins,
            status,
            timeline: newTimeline,
          };
        }
        return ins;
      })
    );

    const target = inspections.find((i) => i.id === id);
    if (target) {
      setBuildings((prev) =>
        prev.map((b) =>
          b.id === target.buildingId ? { ...b, inspectionStatus: status } : b
        )
      );
    }

    showToast(`Moved to "${JOB_STATUS[status].label}"`);
  };

  const recordInspectionFindings = (id: string, findings: InspectionFindings) => {
    setInspections((prev) =>
      prev.map((ins) => {
        if (ins.id === id) {
          const nextStatus: InspectionStatus =
            findings.leakConfirmed === 'Yes'
              ? 'Repair Required'
              : findings.leakConfirmed === 'No'
              ? 'Closed Without Repair'
              : 'Inspecting';

          return {
            ...ins,
            findings,
            status: nextStatus,
            timeline: [
              ...ins.timeline,
              {
                id: `TL-${Date.now()}`,
                timestamp: new Date().toISOString(),
                actor: findings.inspector,
                action: findings.leakConfirmed === 'Yes' ? 'Leak found' : findings.leakConfirmed === 'No' ? 'No leak found' : 'Not sure yet',
                note: findings.notes,
              },
            ],
          };
        }
        return ins;
      })
    );
    // Nothing to repair, so the alerts behind the job close with it.
    const target = inspections.find((i) => i.id === id);
    if (target && findings.leakConfirmed === 'No') {
      const main = alerts.find((a) => a.id === target.alertId);
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === target.alertId || a.inspectionId === id || (main && isAlertOpen(a) && sameProblem(main, a))
            ? { ...a, inspectionId: id, status: 'False Positive', falsePositiveReason: findings.causeSuspected, resolvedAt: new Date().toISOString() }
            : a
        )
      );
      setBuildings((prev) => prev.map((b) => (b.id === target.buildingId ? { ...b, anomalyStatus: 'Normal', inspectionStatus: 'Closed Without Repair' } : b)));
    }
    showToast(`Findings saved`);
  };

  const recordRepair = (id: string, repair: RepairRecord) => {
    const target = inspections.find((i) => i.id === id);
    const dailySaved = target?.estimatedExcessLitresDay ?? 0;

    setInspections((prev) =>
      prev.map((ins) => {
        if (ins.id === id) {
          return {
            ...ins,
            repair,
            status: 'Verified',
            priorityScore: 15,
            verification: {
              status: 'Verified',
              preRepairAverageHourlyLitres: 180,
              postRepairAverageHourlyLitres: 20,
              reductionLitresPerHour: 160,
              reductionPercent: 88,
              dailySavedLitres: dailySaved,
              observationHours: 24,
              verifiedAt: new Date().toISOString(),
              notes: `Repair completed: ${repair.repairDescription}. Flow restored.`,
            },
            timeline: [
              ...ins.timeline,
              {
                id: `TL-${Date.now()}`,
                timestamp: new Date().toISOString(),
                actor: repair.technician,
                action: `Repaired: ${repair.repairDescription}`,
              },
            ],
          };
        }
        return ins;
      })
    );

    if (target) {
      setBuildings((prev) =>
        prev.map((b) =>
          b.id === target.buildingId
            ? { ...b, anomalyStatus: 'Normal', inspectionStatus: 'Verified', priorityScore: 15 }
            : b
        )
      );

      if (target.alertId) {
        const main = alerts.find((a) => a.id === target.alertId);
        setAlerts((prev) =>
          prev.map((a) =>
            a.id === target.alertId || a.inspectionId === id || (main && isAlertOpen(a) && sameProblem(main, a))
              ? {
                  ...a,
                  inspectionId: id,
                  status: 'Resolved',
                  resolvedAt: new Date().toISOString(),
                  resolutionNotes: repair.repairDescription,
                }
              : a
          )
        );
      }
    }

    showToast(`Repair recorded`);
  };

  const verifyInspectionRepair = (id: string) => {
    const ins = inspections.find((i) => i.id === id);
    if (!ins || !ins.repair) return;

    const analysis = verifyRepairOutcome(
      ins.buildingId,
      ins.repair,
      readings,
      settings.waterTariffRMPerM3
    );

    setInspections((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            verification: analysis.result,
            status: analysis.result.status === 'Verified' ? 'Verified' : item.status,
            priorityScore: analysis.result.status === 'Verified' ? 15 : item.priorityScore,
            timeline: [
              ...item.timeline,
              {
                id: `TL-${Date.now()}`,
                timestamp: new Date().toISOString(),
                actor: 'Water meter',
                action: `Repair checked, ${analysis.result.reductionPercent}% less water`,
                note: analysis.result.notes,
              },
            ],
          };
        }
        return item;
      })
    );

    showToast(`Repair checked, ${analysis.result.reductionPercent}% less water`);
  };

  const addBuilding = (building: Building) => {
    setBuildings((prev) => [building, ...prev]);
    showToast(`${building.name} added`);
  };

  const updateBuilding = (building: Building) => {
    setBuildings((prev) => prev.map((b) => (b.id === building.id ? building : b)));
    showToast(`${building.name} saved`);
  };

  const importReadings = (newReadings: MeterReading[]) => {
    const existingTimestamps = new Set(
      readings.map((r) => `${r.buildingId}_${r.timestamp}`)
    );

    const validUnique: MeterReading[] = [];
    let duplicates = 0;

    newReadings.forEach((r) => {
      const key = `${r.buildingId}_${r.timestamp}`;
      if (existingTimestamps.has(key)) {
        duplicates++;
      } else {
        existingTimestamps.add(key);
        validUnique.push(r);
      }
    });

    const combined = [...readings, ...validUnique];
    setReadings(combined);

    const names: Record<string, string> = {};
    buildings.forEach((b) => {
      names[b.id] = b.name;
    });

    const detectionRes = runAnomalyDetection(combined, names, settings, alerts, sensorReadings);
    setAlerts(detectionRes.alerts);

    setBuildings((prev) =>
      prev.map((b) => {
        const last24 = combined.filter((r) => r.buildingId === b.id).slice(-24);
        const currentDailyLitres =
          last24.length > 0 ? last24.reduce((s, r) => s + r.consumptionLitres, 0) : b.currentDailyLitres;
        const bAlerts = detectionRes.alerts.filter((a) => a.buildingId === b.id && a.status !== 'Resolved');
        const scoreRes = calculateBuildingPriorityScore({ ...b, currentDailyLitres }, detectionRes.alerts, settings);
        return {
          ...b,
          currentDailyLitres,
          openAlertsCount: bAlerts.length,
          priorityScore: scoreRes.score,
        };
      })
    );

    showToast(`Imported ${validUnique.length} readings (${duplicates} duplicates skipped). Detection rerun.`);
    return { importedCount: validUnique.length, duplicateCount: duplicates };
  };

  const updateSettings = (newSettings: Partial<AppSettings>) => {
    const merged = { ...settings, ...newSettings };
    setSettings(merged);
    showToast(`Settings saved`);
  };

  const rerunDetection = (using = settings) => {
    const names: Record<string, string> = {};
    buildings.forEach((b) => {
      names[b.id] = b.name;
    });

    const res = runAnomalyDetection(readings, names, using, alerts, sensorReadings);
    setAlerts(res.alerts);

    setBuildings((prev) =>
      prev.map((b) => {
        const scoreRes = calculateBuildingPriorityScore(b, res.alerts, using);
        const bAlerts = res.alerts.filter((a) => a.buildingId === b.id && a.status !== 'Resolved');
        return {
          ...b,
          openAlertsCount: bAlerts.length,
          priorityScore: scoreRes.score,
        };
      })
    );

    showToast(`Checked ${readings.length.toLocaleString()} readings, ${res.alerts.length} alerts`);
  };

  const resetToDemoData = () => {
    localStorage.removeItem(STORAGE_KEYS.SETTINGS);
    localStorage.removeItem(STORAGE_KEYS.BUILDINGS);
    localStorage.removeItem(STORAGE_KEYS.READINGS);
    localStorage.removeItem(STORAGE_KEYS.ALERTS);
    localStorage.removeItem(STORAGE_KEYS.INSPECTIONS);
    localStorage.removeItem(STORAGE_KEYS.RESIDENT_REPORTS);
    localStorage.removeItem(STORAGE_KEYS.REGISTERED_RESIDENTS);

    const demo = generateDemoDataset();
    setSettings(DEFAULT_SETTINGS);
    setBuildings(demo.buildings);
    setReadings(demo.readings);
    setAlerts(demo.initialAlerts);
    setInspections(demo.initialInspections);
    setResidentReports(INITIAL_RESIDENT_REPORTS);
    setRegisteredResidents(INITIAL_REGISTERED_RESIDENTS);

    showToast(`Demo data reset`);
  };

  // Resident Registration Actions
  const addResident = (data: Omit<RegisteredResident, 'id' | 'registeredAt'>): RegisteredResident => {
    const newRes: RegisteredResident = {
      ...data,
      id: `RES-${String(registeredResidents.length + 1).padStart(3, '0')}`,
      registeredAt: new Date().toISOString(),
    };
    setRegisteredResidents((prev) => [newRes, ...prev]);

    const initials = newRes.name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'RS';

    const userProfile: UserProfile = {
      name: newRes.name,
      email: newRes.email,
      role: 'resident',
      roleTitle: `Resident (${newRes.roomNumber})`,
      avatarInitials: initials,
      assignedBuildingId: newRes.buildingId,
    };
    setCurrentUser(userProfile);
    localStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify(userProfile));
    showToast(`Resident ${newRes.name} registered and activated for ${newRes.roomNumber}`);
    return newRes;
  };

  const selectResident = (residentId: string) => {
    const target = registeredResidents.find((r) => r.id === residentId);
    if (!target) return;

    const initials = target.name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'RS';

    const userProfile: UserProfile = {
      name: target.name,
      email: target.email,
      role: 'resident',
      roleTitle: `Resident (${target.roomNumber})`,
      avatarInitials: initials,
      assignedBuildingId: target.buildingId,
    };
    setCurrentUser(userProfile);
    localStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify(userProfile));
    showToast(`Switched active resident to ${target.name} (${target.roomNumber})`);
  };

  // Resident Reports Actions
  const submitResidentReport = (report: Omit<ResidentReport, 'id' | 'reportedAt' | 'status'>) => {
    const newReport: ResidentReport = {
      ...report,
      id: `RR-2026-${String(residentReports.length + 1).padStart(3, '0')}`,
      reportedAt: new Date().toISOString(),
      status: 'Reported',
    };
    setResidentReports((prev) => [newReport, ...prev]);
    showToast(`Report ${newReport.id} sent to the repair team`);
  };

  const updateResidentReportStatus = (id: string, status: ResidentReport['status']) => {
    setResidentReports((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status } : r))
    );
    showToast(`Resident report status updated to ${status}`);
  };

  return (
    <AppContext.Provider
      value={{
        buildings,
        readings,
        alerts,
        sensorReadings,
        localReadings,
        addLocalReading,
        forgetLocalDevice,
        sensorFeedStatus,
        inspections,
        settings,
        currentPage,
        setCurrentPage,
        selectedBuildingId,
        setSelectedBuildingId,
        selectedAlertId,
        setSelectedAlertId,
        selectedInspectionId,
        setSelectedInspectionId,
        dateFilter,
        setDateFilter,
        isDemoMode: true,
        resolveAlert,
        markAlertFalsePositive,
        createInspection,
        updateInspectionStatus,
        recordInspectionFindings,
        recordRepair,
        verifyInspectionRepair,
        addBuilding,
        updateBuilding,
        importReadings,
        updateSettings,
        rerunDetection,
        resetToDemoData,
        searchQuery,
        setSearchQuery,
        toastMessage,
        showToast,
        currentUser,
        isAuthenticated,
        login,
        loginAsGuest,
        logout,
        switchRole,
        supabaseConfigured,
        supabaseUrl,
        setSupabaseCredentials,
        signInWithSupabaseAuth,
        signUpWithSupabaseAuth,
        registeredResidents,
        addResident,
        selectResident,
        residentReports,
        submitResidentReport,
        updateResidentReportStatus,
        themeMode,
        setThemeMode,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
