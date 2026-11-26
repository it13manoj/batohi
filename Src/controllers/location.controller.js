const { Op } = require("sequelize");
const Location = require("../Models/location");

const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return parseFloat((R * c).toFixed(2));
};

const normalizeStatus = (value, fallback = "active") => {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value ? "active" : "inactive";
  const normalized = String(value).trim().toLowerCase();
  if (["active", "1", "true", "enabled"].includes(normalized)) return "active";
  if (["inactive", "0", "false", "disabled"].includes(normalized)) return "inactive";
  return fallback;
};

// Create Area / Location
exports.create = async (req, res) => {
  try {
    const locationName =
      req.body.location_name || req.body.area_name || req.body.name;

    if (!locationName || !String(locationName).trim()) {
      return res.status(400).json({
        success: false,
        message: "location_name (or area_name / name) is required",
      });
    }

    const location = await Location.create({
      location_name: String(locationName).trim(),
      area_code: req.body.area_code || req.body.code || null,
      description: req.body.description || null,
      address: req.body.address || null,
      city: req.body.city || null,
      state: req.body.state || null,
      state_id:
        req.body.state_id !== undefined && req.body.state_id !== ""
          ? parseInt(req.body.state_id, 10)
          : null,
      country: req.body.country || "India",
      pincode: req.body.pincode || null,
      latitude:
        req.body.latitude !== undefined && req.body.latitude !== ""
          ? parseFloat(req.body.latitude)
          : null,
      longitude:
        req.body.longitude !== undefined && req.body.longitude !== ""
          ? parseFloat(req.body.longitude)
          : null,
      radius_km:
        req.body.radius_km !== undefined && req.body.radius_km !== ""
          ? parseFloat(req.body.radius_km)
          : 10,
      status: normalizeStatus(req.body.status, "active"),
    });

    return res.status(201).json({
      success: true,
      message: "Area/Location created successfully",
      data: location,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Location creation failed",
      error: error.message,
    });
  }
};

// Get All Areas / Locations (supports search, status, city, state, pincode filters)
exports.getAll = async (req, res) => {
  try {
    const { search = "", status = "all", city, state, pincode } = req.query;
    const whereCondition = {};

    if (status && status !== "all") {
      whereCondition.status = normalizeStatus(status);
    }
    if (city) {
      whereCondition.city = { [Op.like]: `%${city}%` };
    }
    if (state) {
      whereCondition.state = { [Op.like]: `%${state}%` };
    }
    if (pincode) {
      whereCondition.pincode = { [Op.like]: `%${pincode}%` };
    }
    if (search) {
      whereCondition[Op.or] = [
        { location_name: { [Op.like]: `%${search}%` } },
        { area_code: { [Op.like]: `%${search}%` } },
        { address: { [Op.like]: `%${search}%` } },
        { city: { [Op.like]: `%${search}%` } },
        { state: { [Op.like]: `%${search}%` } },
        { pincode: { [Op.like]: `%${search}%` } },
      ];
    }

    const [locations, total, active, inactive] = await Promise.all([
      Location.findAll({
        where: whereCondition,
        order: [["id", "DESC"]],
      }),
      Location.count().catch(() => 0),
      Location.count({ where: { status: "active" } }).catch(() => 0),
      Location.count({ where: { status: "inactive" } }).catch(() => 0),
    ]);

    return res.status(200).json({
      success: true,
      message: "Locations fetched successfully",
      count: locations.length,
      data: locations,
      meta: {
        total,
        active,
        inactive,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch locations",
      error: error.message,
    });
  }
};

// Get Active Areas / Locations
exports.getActive = async (req, res) => {
  try {
    const locations = await Location.findAll({
      where: { status: "active" },
      order: [["location_name", "ASC"]],
    });

    return res.status(200).json({
      success: true,
      message: "Active locations fetched successfully",
      count: locations.length,
      data: locations,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch active locations",
      error: error.message,
    });
  }
};

// Get Area / Location By ID (supports params.id, query.id, or body.id)
exports.getById = async (req, res) => {
  try {
    const id = req.params.id || req.query.id || req.body?.id;
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Location id is required",
      });
    }

    const location = await Location.findByPk(id);
    if (!location) {
      return res.status(404).json({
        success: false,
        message: "Location not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Location fetched successfully",
      data: location,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch location",
      error: error.message,
    });
  }
};

// Update Area / Location (partial updates supported; id via params, body, or query)
exports.update = async (req, res) => {
  try {
    const id = req.params.id || req.body?.id || req.query.id;
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Location id is required",
      });
    }

    const location = await Location.findByPk(id);
    if (!location) {
      return res.status(404).json({
        success: false,
        message: "Location not found",
      });
    }

    const updateData = {};
    const locationName =
      req.body.location_name ?? req.body.area_name ?? req.body.name;
    if (locationName !== undefined) updateData.location_name = String(locationName).trim();
    if (req.body.area_code !== undefined || req.body.code !== undefined) {
      updateData.area_code = req.body.area_code ?? req.body.code;
    }
    if (req.body.description !== undefined) updateData.description = req.body.description;
    if (req.body.address !== undefined) updateData.address = req.body.address;
    if (req.body.city !== undefined) updateData.city = req.body.city;
    if (req.body.state !== undefined) updateData.state = req.body.state;
    if (req.body.state_id !== undefined) {
      updateData.state_id =
        req.body.state_id === null || req.body.state_id === ""
          ? null
          : parseInt(req.body.state_id, 10);
    }
    if (req.body.country !== undefined) updateData.country = req.body.country;
    if (req.body.pincode !== undefined) updateData.pincode = req.body.pincode;
    if (req.body.latitude !== undefined) {
      updateData.latitude =
        req.body.latitude === null || req.body.latitude === ""
          ? null
          : parseFloat(req.body.latitude);
    }
    if (req.body.longitude !== undefined) {
      updateData.longitude =
        req.body.longitude === null || req.body.longitude === ""
          ? null
          : parseFloat(req.body.longitude);
    }
    if (req.body.radius_km !== undefined) {
      updateData.radius_km =
        req.body.radius_km === null || req.body.radius_km === ""
          ? 10
          : parseFloat(req.body.radius_km);
    }
    if (req.body.status !== undefined) {
      updateData.status = normalizeStatus(req.body.status, location.status);
    }

    await location.update(updateData);

    return res.status(200).json({
      success: true,
      message: "Location updated successfully",
      data: location,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Location update failed",
      error: error.message,
    });
  }
};

// Update Status (active / inactive)
exports.updateStatus = async (req, res) => {
  try {
    const id = req.params.id || req.body?.id || req.query.id;
    const { status } = req.body || {};

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Location id is required",
      });
    }

    const location = await Location.findByPk(id);
    if (!location) {
      return res.status(404).json({
        success: false,
        message: "Location not found",
      });
    }

    const nextStatus =
      status !== undefined
        ? normalizeStatus(status, location.status)
        : location.status === "active"
          ? "inactive"
          : "active";

    await location.update({ status: nextStatus });

    return res.status(200).json({
      success: true,
      message: `Location status updated to ${nextStatus}`,
      data: location,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to update location status",
      error: error.message,
    });
  }
};

// Delete Area / Location
exports.delete = async (req, res) => {
  try {
    const id = req.params.id || req.body?.id || req.query.id;
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Location id is required",
      });
    }

    const location = await Location.findByPk(id);
    if (!location) {
      return res.status(404).json({
        success: false,
        message: "Location not found",
      });
    }

    await location.destroy();

    return res.status(200).json({
      success: true,
      message: "Location deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Location deletion failed",
      error: error.message,
    });
  }
};

// Get Areas / Locations by State (supports numeric state_id or state name)
exports.getByState = async (req, res) => {
  try {
    const stateParam = req.params.state || req.params.stateId || req.query.state || req.query.state_id;
    if (!stateParam) {
      return res.status(400).json({
        success: false,
        message: "State parameter is required",
      });
    }

    const { status } = req.query;
    const isNumeric = /^\d+$/.test(String(stateParam).trim());
    const whereCondition = {
      ...(isNumeric
        ? {
            [Op.or]: [
              { state_id: parseInt(stateParam, 10) },
              { state: String(stateParam).trim() },
            ],
          }
        : {
            state: { [Op.like]: `%${String(stateParam).trim()}%` },
          }),
    };

    if (status && status !== "all") {
      whereCondition.status = normalizeStatus(status);
    }

    const locations = await Location.findAll({
      where: whereCondition,
      order: [["id", "DESC"]],
    });

    return res.status(200).json({
      success: true,
      message: "State service areas fetched successfully",
      count: locations.length,
      data: locations,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch service areas by state",
      error: error.message,
    });
  }
};

// Update or Upsert Service Area(s) by State (supports PUT/PATCH /service-areas/state/:state)
exports.updateByState = async (req, res) => {
  try {
    const stateParam = req.params.state || req.params.stateId || req.body?.state_id || req.body?.state;
    if (!stateParam) {
      return res.status(400).json({
        success: false,
        message: "State parameter is required",
      });
    }

    const isNumeric = /^\d+$/.test(String(stateParam).trim());
    const whereCondition = isNumeric
      ? {
          [Op.or]: [
            { state_id: parseInt(stateParam, 10) },
            { state: String(stateParam).trim() },
          ],
        }
      : {
          state: { [Op.like]: `%${String(stateParam).trim()}%` },
        };

    const rawStatus =
      req.body?.status !== undefined
        ? req.body.status
        : req.body?.is_active !== undefined
          ? req.body.is_active
          : req.body?.isActive;

    const updateData = {};
    if (rawStatus !== undefined) updateData.status = normalizeStatus(rawStatus, "active");
    if (req.body?.location_name || req.body?.area_name || req.body?.name) {
      updateData.location_name = String(
        req.body.location_name || req.body.area_name || req.body.name,
      ).trim();
    }
    if (req.body?.state !== undefined) updateData.state = req.body.state;
    if (req.body?.city !== undefined) updateData.city = req.body.city;
    if (req.body?.address !== undefined) updateData.address = req.body.address;
    if (req.body?.pincode !== undefined) updateData.pincode = req.body.pincode;
    if (req.body?.radius_km !== undefined) updateData.radius_km = parseFloat(req.body.radius_km);
    if (req.body?.latitude !== undefined) updateData.latitude = parseFloat(req.body.latitude);
    if (req.body?.longitude !== undefined) updateData.longitude = parseFloat(req.body.longitude);

    const existing = await Location.findAll({ where: whereCondition });

    if (existing.length > 0) {
      if (Object.keys(updateData).length > 0) {
        await Location.update(updateData, { where: whereCondition });
      }
      const updated = await Location.findAll({ where: whereCondition, order: [["id", "DESC"]] });
      return res.status(200).json({
        success: true,
        message: "State service areas updated successfully",
        count: updated.length,
        data: updated,
      });
    }

    // Create initial service area entry for this state if none exists yet
    const created = await Location.create({
      location_name:
        updateData.location_name ||
        req.body?.state ||
        (isNumeric ? `State ${stateParam}` : String(stateParam).trim()),
      state: req.body?.state || (isNumeric ? null : String(stateParam).trim()),
      state_id: isNumeric ? parseInt(stateParam, 10) : req.body?.state_id || null,
      city: updateData.city || null,
      address: updateData.address || null,
      pincode: updateData.pincode || null,
      latitude: updateData.latitude ?? null,
      longitude: updateData.longitude ?? null,
      radius_km: updateData.radius_km ?? 10,
      country: req.body?.country || "India",
      status: updateData.status || "active",
    });

    return res.status(200).json({
      success: true,
      message: "State service area created and updated successfully",
      count: 1,
      data: [created],
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to update service areas by state",
      error: error.message,
    });
  }
};

// Get Areas / Locations by City
exports.getByCity = async (req, res) => {
  try {
    const cityParam = req.params.city || req.query.city;
    if (!cityParam) {
      return res.status(400).json({
        success: false,
        message: "City parameter is required",
      });
    }

    const locations = await Location.findAll({
      where: { city: { [Op.like]: `%${String(cityParam).trim()}%` } },
      order: [["id", "DESC"]],
    });

    return res.status(200).json({
      success: true,
      message: "City service areas fetched successfully",
      count: locations.length,
      data: locations,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch service areas by city",
      error: error.message,
    });
  }
};

// Check if coordinates / city / pincode fall inside an active service area
exports.checkServiceability = async (req, res) => {
  try {
    const lat =
      req.query.latitude ??
      req.query.lat ??
      req.query.fromLat ??
      req.body?.latitude ??
      req.body?.lat ??
      req.body?.fromLat ??
      req.body?.pickupLat;
    const lng =
      req.query.longitude ??
      req.query.lng ??
      req.query.fromLng ??
      req.body?.longitude ??
      req.body?.lng ??
      req.body?.fromLng ??
      req.body?.pickupLng;
    const city = req.query.city ?? req.body?.city;
    const pincode = req.query.pincode ?? req.body?.pincode;

    const activeAreas = await Location.findAll({
      where: { status: "active" },
    });

    if (lat !== undefined && lng !== undefined) {
      const targetLat = parseFloat(lat);
      const targetLng = parseFloat(lng);

      const matched = activeAreas
        .filter((area) => area.latitude !== null && area.longitude !== null)
        .map((area) => {
          const distanceKm = calculateDistanceKm(
            targetLat,
            targetLng,
            parseFloat(area.latitude),
            parseFloat(area.longitude),
          );
          const radiusKm = parseFloat(area.radius_km || 10);
          return {
            ...area.toJSON(),
            distance_km: distanceKm,
            within_radius: distanceKm <= radiusKm,
          };
        })
        .filter((area) => area.within_radius)
        .sort((a, b) => a.distance_km - b.distance_km);

      return res.status(200).json({
        success: true,
        serviceable: matched.length > 0,
        count: matched.length,
        data: matched,
      });
    }

    if (city || pincode) {
      const matched = activeAreas.filter((area) => {
        const cityMatch =
          city &&
          area.city &&
          area.city.toLowerCase() === String(city).trim().toLowerCase();
        const pinMatch =
          pincode &&
          area.pincode &&
          String(area.pincode).trim() === String(pincode).trim();
        return cityMatch || pinMatch;
      });

      return res.status(200).json({
        success: true,
        serviceable: matched.length > 0,
        count: matched.length,
        data: matched,
      });
    }

    return res.status(400).json({
      success: false,
      message: "Provide latitude & longitude, or city / pincode to check serviceability",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to check area serviceability",
      error: error.message,
    });
  }
};
