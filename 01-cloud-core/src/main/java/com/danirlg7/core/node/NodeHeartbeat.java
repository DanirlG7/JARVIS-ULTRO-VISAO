package com.danirlg7.core.node;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

@Entity
@Table(name = "node_heartbeat")
public class NodeHeartbeat {

    @Id
    @Column(name = "node_name", length = 50, nullable = false)
    private String nodeName;

    @Column(name = "state", length = 20, nullable = false)
    private String state;

    @Column(name = "last_seen", nullable = false)
    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    private Instant lastSeen;

    protected NodeHeartbeat() {
    }

    public NodeHeartbeat(String nodeName, String state, Instant lastSeen) {
        this.nodeName = nodeName;
        this.state = state;
        this.lastSeen = lastSeen;
    }

    public String getNodeName() {
        return nodeName;
    }

    public void setNodeName(String nodeName) {
        this.nodeName = nodeName;
    }

    public String getState() {
        return state;
    }

    public void setState(String state) {
        this.state = state;
    }

    public Instant getLastSeen() {
        return lastSeen;
    }

    public void setLastSeen(Instant lastSeen) {
        this.lastSeen = lastSeen;
    }
}
