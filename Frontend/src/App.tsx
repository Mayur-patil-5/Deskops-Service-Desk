
import { useState } from "react";
import type { FormEvent } from "react";
import api from "./api";
import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate, useParams } from "react-router-dom";
import "./App.css";
import DemoDashboard from "./DemoDashboard";


interface Ticket {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  roomId?: string;
  room?: {
    id: string;
    name: string;
  };
}

interface Room {
  id: string;
  name: string;
}





function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem("token");

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}





function Dashboard() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const userName = user.name || "User";
  const userRole = user.role || "Member";
  const organisationName = user.organisation?.name || "My Workspace";

  const navigate = useNavigate();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ticketLoading, setTicketLoading] = useState(true);
  const [ticketError, setTicketError] = useState("");
  const totalTickets = tickets.length;

  const openTickets = tickets.filter(
    (ticket) => ticket.status === "OPEN"
  ).length;

  const inProgressTickets = tickets.filter(
    (ticket) => ticket.status === "IN_PROGRESS"
  ).length;

  const resolvedTickets = tickets.filter(
    (ticket) => ticket.status === "RESOLVED"
  ).length;

  const stats = [
    {
      label: "Total Tickets",
      value: totalTickets.toString(),
      change: "Live data",
      icon: "🎫",
    },
    {
      label: "Open Tickets",
      value: openTickets.toString(),
      change: "Live data",
      icon: "📂",
    },
    {
      label: "In Progress",
      value: inProgressTickets.toString(),
      change: "Live data",
      icon: "⚡",
    },
    {
      label: "Resolved",
      value: resolvedTickets.toString(),
      change: "Live data",
      icon: "✓",
    },
  ];

  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomLoading, setRoomLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [newTicket, setNewTicket] = useState({
    title: "",
    description: "",
    roomId: "",
  });

  const [creatingTicket, setCreatingTicket] = useState(false);
  const [createError, setCreateError] = useState("");

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/", { replace: true });
  };

  useEffect(() => {
    const fetchTickets = async () => {
      try {
        const response = await api.get("/tickets");
        setTickets(response.data.tickets || []);
      } catch (error) {
        console.error("Failed to fetch tickets:", error);
        setTicketError("Unable to load tickets. Please try again.");
      } finally {
        setTicketLoading(false);
      }
    };

    

    const fetchRooms = async () => {
      try {
        const response = await api.get("/rooms");
        setRooms(response.data.rooms || []);
      } catch (error) {
        console.error("Failed to fetch rooms:", error);
      } finally {
        setRoomLoading(false);
      }
    };

    fetchTickets();
    fetchRooms();
  }, []);

  const handleCreateTicket = async (event: FormEvent) => {
    event.preventDefault();

    setCreatingTicket(true);
    setCreateError("");

    try {
      await api.post("/tickets", newTicket);

      // Refresh tickets after successful creation
      const response = await api.get("/tickets");
      setTickets(response.data.tickets || []);

      // Reset form and close modal
      setNewTicket({
        title: "",
        description: "",
        roomId: "",
      });

      setShowCreateForm(false);
    } catch (error: any) {
      console.error("Create ticket error:", error);

      setCreateError(
        error.response?.data?.message ||
        "Failed to create ticket. Please try again."
      );
    } finally {
      setCreatingTicket(false);
    }
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><span>◈</span> DeskOps</div>

        <p className="nav-heading">WORKSPACE</p>
        <nav>
          <Link className="active" to="/dashboard">▦ <span>Dashboard</span></Link>
          <a href="#tickets">▤ <span>Tickets</span></a>
          <a href="#tickets">♧ <span>Assignments</span></a>
          <a href="#tickets">◷ <span>SLA Monitoring</span></a>
          <a href="#tickets">♙ <span>Technicians</span></a>
        </nav>

        <p className="nav-heading">MANAGEMENT</p>
        <nav>
          <a href="#tickets">⌂ <span>Properties</span></a>
          <a href="#tickets">⚙ <span>Settings</span></a>
        </nav>

        <div className="profile">
          <div className="avatar">
            {userName.charAt(0).toUpperCase()}
          </div>
          <div>
            <strong>{userName}</strong>
            <small>{userRole}</small>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Workspace /</span> Dashboard
          </div>

          <div className="top-actions">
            <span>🔔</span>
            <span className="org">{organisationName}</span>
            <button onClick={handleLogout} className="logout-link">
              Logout
            </button>
          </div>
        </header>

        <section className="content">
          {showCreateForm && (
            <div className="modal-overlay">
              <div className="create-ticket-modal">
                <div className="modal-header">
                  <h2>Create New Ticket</h2>

                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                  >
                    ×
                  </button>
                </div>

                <form onSubmit={handleCreateTicket}>
                  <label>Ticket Title</label>
                  <input
                    type="text"
                    placeholder="Enter ticket title"
                    value={newTicket.title}
                    onChange={(e) =>
                      setNewTicket({ ...newTicket, title: e.target.value })
                    }
                    minLength={3}
                    required
                  />

                  <label>Description</label>
                  <textarea
                    placeholder="Describe the issue..."
                    value={newTicket.description}
                    onChange={(e) =>
                      setNewTicket({ ...newTicket, description: e.target.value })
                    }
                    minLength={5}
                    required
                  />

                  <label>Select Room</label>
                  <select
                    value={newTicket.roomId}
                    onChange={(e) =>
                      setNewTicket({ ...newTicket, roomId: e.target.value })
                    }
                    required
                    disabled={roomLoading}
                  >
                    <option value="">Select a room</option>

                    {rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.name.trim()}
                      </option>
                    ))}
                  </select>

                  {createError && (
                    <p className="error-message">{createError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={creatingTicket || roomLoading || rooms.length === 0}
                  >
                    {creatingTicket ? "Creating..." : "Create Ticket"}
                  </button>
                </form>
              </div>
            </div>
          )}
          <div className="welcome">
            <div>
              <p className="eyebrow">OVERVIEW</p>
              <h1>Good morning, {userName} 👋</h1>
              <p>Here's what's happening with your service desk today.</p>
            </div>

            <button
              className="create-btn"
              onClick={() => setShowCreateForm(true)}
            >
              + Create ticket
            </button>
          </div>

          <div className="stats">
            {stats.map((stat) => (
              <div className="stat-card" key={stat.label}>
                <div className="stat-top">
                  <span>{stat.label}</span>
                  <span>{stat.icon}</span>
                </div>
                <h2>{stat.value}</h2>
                <small><b>{stat.change}</b> vs last month</small>
              </div>
            ))}
          </div>

          <section className="panel" id="tickets">
            <div className="panel-header">
              <div>
                <h2>Recent tickets</h2>
                <p>Monitor and manage your latest requests.</p>
              </div>
              <Link to="/tickets">
                View all tickets
              </Link>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>TICKET</th>
                    <th>SUBJECT</th>
                    <th>LOCATION</th>
                    <th>PRIORITY</th>
                    <th>STATUS</th>
                  </tr>
                </thead>

                <tbody>
                  {ticketLoading ? (
                    <tr>
                      <td colSpan={5}>Loading tickets...</td>
                    </tr>
                  ) : ticketError ? (
                    <tr>
                      <td colSpan={5}>{ticketError}</td>
                    </tr>
                  ) : tickets.length === 0 ? (
                    <tr>
                      <td colSpan={5}>No tickets found.</td>
                    </tr>
                  ) : (
                          tickets.map((ticket) => (
                            <tr
                              key={ticket.id}
                              className="ticket-row"
                              onClick={() => navigate(`/tickets/${ticket.id}`)}
                            >
                        <td>{ticket.id.slice(0, 8)}</td>
                        <td>{ticket.title}</td>
                        <td>{ticket.room?.name || "—"}</td>
                        <td>
                          <span className={`priority ${(ticket.priority || "medium").toLowerCase()}`}>
                            {ticket.priority || "N/A"}
                          </span>
                        </td>
                        <td>
                          <span className={`status ${ticket.status.toLowerCase().replace("_", "-")}`}>
                            {ticket.status.replace("_", " ")}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </section>
      </main>
    </div>
  );
}

function TicketDetails() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();

  const [ticket, setTicket] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    const fetchTicket = async () => {
      try {
        const response = await api.get(`/tickets/${ticketId}`);
        console.log("Ticket details:", response.data.ticket);
        setTicket(response.data.ticket);
      } catch (err: any) {
        setError(
          err.response?.data?.message || "Unable to load ticket."
        );
      } finally {
        setLoading(false);
      }
    };

    if (ticketId) {
      fetchTicket();
    }
  }, [ticketId]);

  const handleStatusUpdate = async (newStatus: string) => {
    setUpdatingStatus(true);
    setError("");

    try {
      const response = await api.patch(
        `/tickets/${ticketId}/status`,
        { status: newStatus }
      );

      setTicket(response.data.ticket);
    } catch (err: any) {
      setError(
        err.response?.data?.message || "Failed to update ticket status."
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (loading) {
    return <div className="page-message">Loading ticket...</div>;
  }

  if (error || !ticket) {
    return (
      <div className="page-message">
        <p>{error || "Ticket not found."}</p>
        <button onClick={() => navigate("/dashboard")}>
          Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="ticket-details-page">
      <button
        className="back-btn"
        onClick={() => navigate("/dashboard")}
      >
        ← Back to Dashboard
      </button>

      <div className="ticket-details-card">
        <h1>{ticket.title}</h1>

        <p className="ticket-id">Ticket ID: {ticket.id}</p>

        <div className="ticket-info">
          <div>
            <strong>Status</strong>
            <p>{ticket.status?.replace("_", " ")}</p>
          </div>

          <div>
            <strong>Priority</strong>
            <p>{ticket.priority}</p>
          </div>

          <div>
            <strong>Room ID</strong>
            <p>{ticket.roomId || "Not assigned"}</p>
          </div>
        </div>
        <div className="status-actions">
          <h3>Update Status</h3>

          <button
            disabled={updatingStatus || ticket.status === "IN_PROGRESS"}
            onClick={() => handleStatusUpdate("IN_PROGRESS")}
          >
            Start Progress
          </button>

          <button
            disabled={updatingStatus || ticket.status === "RESOLVED"}
            onClick={() => handleStatusUpdate("RESOLVED")}
          >
            Resolve Ticket
          </button>

          <button
            disabled={updatingStatus || ticket.status === "CLOSED"}
            onClick={() => handleStatusUpdate("CLOSED")}
          >
            Close Ticket
          </button>
        </div>

        <div className="ticket-description">
          <h3>Description</h3>
          <p>{ticket.description}</p>
        </div>

        {/* Activity Timeline */}
        <div className="ticket-timeline">
          <h3>Activity Timeline</h3>

          {ticket.events?.length > 0 ? (
            ticket.events.map((event: any) => (
              <div className="timeline-item" key={event.id}>
                <div className="timeline-dot"></div>

                <div className="timeline-content">
                  <strong>
                    {event.fromStatus.replace("_", " ")} →{" "}
                    {event.toStatus.replace("_", " ")}
                  </strong>

                  <p>Updated by: {event.actorId}</p>

                  <small>
                    {new Date(event.createdAt).toLocaleString()}
                  </small>
                </div>
              </div>
            ))
          ) : (
            <p>No activity recorded yet.</p>
          )}
        </div>
      </div>
    </div>   
  );
}


function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await api.post("/auth/login", {
        email,
        password,
      });

      const { token, user } = response.data;

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));

      navigate("/dashboard");
    } catch (err: any) {
      setError(
        err.response?.data?.message || "Login failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">◈</div>
        <h1>Welcome back</h1>
        <p>Sign in to your DeskOps workspace</p>

        <form onSubmit={handleLogin}>
          <label>Email address</label>
          <input
            type="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label>Password</label>
          <input
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && <p className="login-error">{error}</p>}

          <button className="login-submit" type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
          <button
            type="button"
            onClick={() => navigate("/")}
            style={{
              width: "100%",
              padding: "12px",
              marginTop: "12px",
              background: "transparent",
              border: "1px solid #d1d5db",
              borderRadius: "8px",
              cursor: "pointer",
              color: "#374151",
              fontWeight: "600"
            }}
          >
            ← Back to Dashboard
          </button>
        </form>

        <small>Secure service desk management</small>
      </div>
    </div>
  );
}


function TicketsPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchTickets = async () => {
      try {
        const response = await api.get("/tickets");
        setTickets(response.data.tickets || []);
      } catch (error) {
        console.error("Failed to fetch tickets:", error);
        setError("Unable to load tickets. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchTickets();
  }, []);

  return (
    <div className="app">
      <main className="main">
        <header className="topbar">
          <div>
            <Link to="/dashboard">Dashboard</Link> / Tickets
          </div>
        </header>

        <section className="content">
          <div className="welcome">
            <div>
              <p className="eyebrow">WORKSPACE</p>
              <h1>All Tickets</h1>
              <p>View and manage all service requests.</p>
            </div>

            <Link className="create-btn" to="/dashboard">
              Back to Dashboard
            </Link>
          </div>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Tickets ({tickets.length})</h2>
                <p>All tickets in your workspace.</p>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>TICKET ID</th>
                    <th>TITLE</th>
                    <th>DESCRIPTION</th>
                    <th>ROOM</th>
                    <th>PRIORITY</th>
                    <th>STATUS</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6}>Loading tickets...</td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td colSpan={6}>{error}</td>
                    </tr>
                  ) : tickets.length === 0 ? (
                    <tr>
                      <td colSpan={6}>No tickets found.</td>
                    </tr>
                  ) : (
                    tickets.map((ticket) => (
                      <tr key={ticket.id} className="ticket-row">
                        <td>{ticket.id.slice(0, 8)}</td>
                        <td>
                          <Link to={`/tickets/${ticket.id}`}>
                            {ticket.title}
                          </Link>
                        </td>
                        <td>{ticket.description}</td>
                        <td>{ticket.room?.name || "—"}</td>
                        <td>
                          <span
                            className={`priority ${(ticket.priority || "medium").toLowerCase()}`}
                          >
                            {ticket.priority || "N/A"}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`status ${ticket.status.toLowerCase().replace("_", "-")}`}
                          >
                            {ticket.status.replace("_", " ")}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </section>
      </main>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DemoDashboard />} />
        <Route path="/login" element={<Login />} />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/tickets"
          element={
            <ProtectedRoute>
              <TicketsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/tickets/:ticketId"
          element={
            <ProtectedRoute>
              <TicketDetails />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
