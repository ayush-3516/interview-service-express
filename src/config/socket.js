const { Server } = require("socket.io");

function initializeSocket(server) {
    const io = new Server(server);

    io.on("connection", (socket) => {
        console.log("A user connected:", socket.id);

        socket.on("disconnect", () => {
            console.log("User disconnected:", socket.id);
        });

        // Additional event handlers can be added here
    });

    return io;
}

module.exports = { initializeSocket };