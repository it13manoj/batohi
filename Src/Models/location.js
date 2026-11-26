const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const Location = sequelize.define("Location", {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },

    location_name: {
        type: DataTypes.STRING,
        allowNull: false
    },

    area_code: {
        type: DataTypes.STRING(50),
        allowNull: true
    },

    description: {
        type: DataTypes.TEXT,
        allowNull: true
    },

    address: {
        type: DataTypes.STRING,
        allowNull: true
    },

    city: {
        type: DataTypes.STRING,
        allowNull: true
    },

    state: {
        type: DataTypes.STRING,
        allowNull: true
    },

    state_id: {
        type: DataTypes.INTEGER,
        allowNull: true
    },

    country: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: "India"
    },

    pincode: {
        type: DataTypes.STRING,
        allowNull: true
    },

    latitude: {
        type: DataTypes.DECIMAL(10, 7),
        allowNull: true
    },

    longitude: {
        type: DataTypes.DECIMAL(10, 7),
        allowNull: true
    },

    radius_km: {
        type: DataTypes.DECIMAL(6, 2),
        allowNull: true,
        defaultValue: 10
    },

    status: {
        type: DataTypes.ENUM("active", "inactive"),
        defaultValue: "active"
    }

}, {
    tableName: "locations",
    timestamps: true
});

module.exports = Location;