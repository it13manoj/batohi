const express = require("express");
const locationController = require("../controllers/location.controller");

const Route = express.Router();

// Create Area / Location
Route.post("/create", locationController.create);
Route.post("/", locationController.create);

// Read Areas / Locations
Route.get("/find", locationController.getAll);
Route.get("/active", locationController.getActive);
Route.get("/state/:state", locationController.getByState);
Route.put("/state/:state", locationController.updateByState);
Route.patch("/state/:state", locationController.updateByState);
Route.get("/city/:city", locationController.getByCity);
Route.get("/check", locationController.checkServiceability);
Route.post("/check", locationController.checkServiceability);
Route.get("/check-serviceability", locationController.checkServiceability);
Route.post("/check-serviceability", locationController.checkServiceability);
Route.get("/findbyid", locationController.getById);
Route.get("/findbyid/:id", locationController.getById);
Route.get("/", locationController.getAll);
Route.get("/:id", locationController.getById);

// Update Area / Location
Route.put("/update", locationController.update);
Route.put("/update/:id", locationController.update);
Route.put("/:id", locationController.update);

// Status (Active / Inactive)
Route.patch("/status/:id", locationController.updateStatus);
Route.patch("/:id/status", locationController.updateStatus);
Route.put("/:id/status", locationController.updateStatus);

// Delete Area / Location
Route.delete("/delete/:id", locationController.delete);
Route.delete("/delete", locationController.delete);
Route.delete("/:id", locationController.delete);

module.exports = Route;
