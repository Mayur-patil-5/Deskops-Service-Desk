
import { useState } from "react";
import { Link } from "react-router-dom";

type Ticket = {
    id: string;
    title: string;
    room: string;
    priority: string;
    status: string;
    description?: string;
    createdAt?: string;
};

const initialTickets: Ticket[] = [
    { id: "TKT-1024", title: "AC not cooling", room: "Room 204", priority: "HIGH", status: "OPEN" },
    { id: "TKT-1025", title: "Water leakage", room: "Room 108", priority: "MEDIUM", status: "IN_PROGRESS" },
    { id: "TKT-1026", title: "Electrical maintenance", room: "Room 305", priority: "LOW", status: "RESOLVED" },
    { id: "TKT-1027", title: "Network connectivity", room: "Room 201", priority: "HIGH", status: "OPEN" },
];

export default function DemoDashboard() {
    const [tickets, setTickets] = useState<Ticket[]>(initialTickets);
    const [showForm, setShowForm] = useState(false);
    const [title, setTitle] = useState("");
    const [room, setRoom] = useState("");
    const [priority, setPriority] = useState("MEDIUM");
    const [message, setMessage] = useState("");
    const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);

    const handleCreateTicket = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        const newTicket: Ticket = {
            id: `TKT-${1024 + tickets.length}`,
            title,
            room,
            priority,
            status: "OPEN",
            description: `Demo service request for ${room}.`,
            createdAt: new Date().toLocaleString()
        };

        setTickets((previous) => [newTicket, ...previous]);
        setTitle("");
        setRoom("");
        setPriority("MEDIUM");
        setShowForm(false);
        setMessage("ticket created successfully!");
    };

    const stats = [
        { label: "Total Tickets", value: 128 + tickets.length - 4, icon: "🎫" },
        { label: "Open Tickets", value: 24 + tickets.filter(t => t.status === "OPEN").length - 2, icon: "📂" },
        { label: "In Progress", value: 18, icon: "⚡" },
        { label: "Resolved", value: 86, icon: "✓" },
    ];

    if (selectedTicket) {
        return (
            <div className="app">
                <aside className="sidebar">
                    <div className="brand"><span>◈</span> DeskOps</div>

                    <p className="nav-heading">WORKSPACE</p>
                    <nav>
                        <Link to="/">▦ <span>Dashboard</span></Link>
                        <a href="#demo-tickets">▤ <span>Tickets</span></a>
                    </nav>
                </aside>

                <main className="main">
                    <header className="topbar">
                        <div>Workspace / Ticket Details</div>
                        <div className="top-actions">
                            <span className="org">Demo Workspace</span>
                            <Link className="logout-link" to="/login">Sign in</Link>
                        </div>
                    </header>

                    <section className="content">
                        <button
                            className="create-btn"
                            onClick={() => setSelectedTicket(null)}
                        >
                            ← Back to Dashboard
                        </button>

                        <section className="panel" style={{ padding: "24px", marginTop: "20px" }}>
                            <p className="eyebrow">TICKET</p>

                            <h1>{selectedTicket.title}</h1>

                            <p style={{ marginTop: "12px" }}>
                                Ticket ID: <strong>{selectedTicket.id}</strong>
                            </p>

                            <p>
                                Location: <strong>{selectedTicket.room}</strong>
                            </p>

                            <p>
                                Priority:{" "}
                                <span className={`priority ${selectedTicket.priority.toLowerCase()}`}>
                                    {selectedTicket.priority}
                                </span>
                            </p>

                            <p>
                                Status:{" "}
                                <span className={`status ${selectedTicket.status.toLowerCase().replace("_", "-")}`}>
                                    {selectedTicket.status.replace("_", " ")}
                                </span>
                            </p>

                            <hr />

                            <h2>Description</h2>
                            <p>
                                {selectedTicket.description ||
                                    `Service request regarding ${selectedTicket.title.toLowerCase()} at ${selectedTicket.room}.`}
                            </p>

                            <hr />

                            <h2>Activity Timeline</h2>

                            <div style={{ marginTop: "20px" }}>
                                <div style={{
                                    borderLeft: "3px solid #2563eb",
                                    padding: "0 0 20px 16px"
                                }}>
                                    <strong>Ticket Created</strong>
                                    <p>Ticket created in the  workspace.</p>
                                    <small>
                                        {selectedTicket.createdAt || "Sample demonstration activity"}
                                    </small>
                                </div>

                                <div style={{
                                    borderLeft: "3px solid #16a34a",
                                    padding: "0 0 0 16px"
                                }}>
                                    <strong>Current Status: {selectedTicket.status.replace("_", " ")}</strong>
                                    <p>Current ticket status in mode.</p>
                                </div>
                            </div>
                        </section>
                    </section>
                </main>
            </div>
        );
    }

    return (
        <div className="app">
            <aside className="sidebar">
                <div className="brand"><span>◈</span> DeskOps</div>

                <p className="nav-heading">WORKSPACE</p>
                <nav>
                    <Link className="active" to="/">▦ <span>Dashboard</span></Link>
                    <a href="#demo-tickets">▤ <span>Tickets</span></a>
                    <a href="#demo-tickets">♧ <span>Assignments</span></a>
                    <a href="#demo-tickets">◷ <span>SLA Monitoring</span></a>
                </nav>

                <p className="nav-heading">MANAGEMENT</p>
                <nav>
                    <a href="#demo-tickets">⌂ <span>Properties</span></a>
                </nav>
            </aside>

            <main className="main">
                <header className="topbar">
                    <div>Workspace / Dashboard</div>
                    <div className="top-actions">
                        <span className="org">Demo Workspace</span>
                        <Link className="logout-link" to="/login">Sign in</Link>
                    </div>
                </header>

                <section className="content">
                    <div className="welcome">
                        <div>
                            <p className="eyebrow">PUBLIC PREVIEW</p>
                            <h1>Welcome to DeskOps 👋</h1>
                            <p>Explore how DeskOps simplifies service desk management.</p>
                        </div>

                        <button
                            className="create-btn"
                            type="button"
                            onClick={() => {
                                setShowForm(!showForm);
                                setMessage("");
                            }}
                        >
                            + Create Ticket
                        </button>
                    </div>

                    <div style={{
                        background: "#e8f3ff",
                        color: "#1759a5",
                        padding: "12px 16px",
                        borderRadius: "8px",
                        marginBottom: "20px"
                    }}>
                        <strong>DEMO MODE</strong>
                    </div>

                    {message && (
                        <p style={{ color: "green", marginBottom: "16px" }}>
                            {message}
                        </p>
                    )}

                    {showForm && (
                        <section className="panel" style={{ padding: "24px", marginBottom: "20px" }}>
                            <h2>Create a Demo Ticket</h2>

                            <form onSubmit={handleCreateTicket}>
                                <div style={{ marginBottom: "15px" }}>
                                    <label>Ticket Subject</label>
                                    <input
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        placeholder="e.g. AC not working"
                                        required
                                        style={{ display: "block", width: "100%", padding: "12px", marginTop: "6px" }}
                                    />
                                </div>

                                <div style={{ marginBottom: "15px" }}>
                                    <label>Room / Location</label>
                                    <input
                                        value={room}
                                        onChange={(e) => setRoom(e.target.value)}
                                        placeholder="e.g. Room 205"
                                        required
                                        style={{ display: "block", width: "100%", padding: "12px", marginTop: "6px" }}
                                    />
                                </div>

                                <div style={{ marginBottom: "15px" }}>
                                    <label>Priority</label>
                                    <select
                                        value={priority}
                                        onChange={(e) => setPriority(e.target.value)}
                                        style={{ display: "block", width: "100%", padding: "12px", marginTop: "6px" }}
                                    >
                                        <option value="LOW">Low</option>
                                        <option value="MEDIUM">Medium</option>
                                        <option value="HIGH">High</option>
                                    </select>
                                </div>

                                <button className="create-btn" type="submit">
                                    Submit Demo Ticket
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setShowForm(false)}
                                    style={{ marginLeft: "10px", padding: "12px" }}
                                >
                                    Cancel
                                </button>
                            </form>
                        </section>
                    )}

                    <div className="stats">
                        {stats.map((stat) => (
                            <div className="stat-card" key={stat.label}>
                                <div className="stat-top">
                                    <span>{stat.label}</span>
                                    <span>{stat.icon}</span>
                                </div>
                                <h2>{stat.value}</h2>
                                <small>Sample demonstration data</small>
                            </div>
                        ))}
                    </div>

                    <section className="panel" id="demo-tickets">
                        <div className="panel-header">
                            <div>
                                <h2>Recent tickets</h2>
                                <p>Example service requests from a demo workspace.</p>
                            </div>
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
                                    {tickets.map((ticket) => (
                                        <tr
                                            key={ticket.id}
                                            onClick={() => setSelectedTicket(ticket)}
                                            style={{ cursor: "pointer" }}
                                        >
                                            <td>{ticket.id}</td>
                                            <td>{ticket.title}</td>
                                            <td>{ticket.room}</td>
                                            <td>
                                                <span className={`priority ${ticket.priority.toLowerCase()}`}>
                                                    {ticket.priority}
                                                </span>
                                            </td>
                                            <td>
                                                <span className={`status ${ticket.status.toLowerCase().replace("_", "-")}`}>
                                                    {ticket.status.replace("_", " ")}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div style={{ padding: "20px", textAlign: "center" }}>
                            <p>Want to access real tickets and manage your service desk?</p>
                            <Link className="create-btn" to="/login">
                                Login to DeskOps
                            </Link>
                        </div>
                    </section>
                </section>
            </main>
        </div>
    );
}






















